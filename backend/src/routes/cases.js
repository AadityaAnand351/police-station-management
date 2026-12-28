const path = require('path');
const fs = require('fs');
const express = require('express');
const { body } = require('express-validator');
const env = require('../config/env');
const {
  Case,
  User,
  PoliceStation,
  Counter,
  CaseAssignment,
  ProgressReport,
  SupervisoryInstruction,
  Document,
  AuditLog,
  nextSequence,
} = require('../models');
const {
  ROLES,
  CASE_STATUS,
  CASE_STATUSES,
  CLOSED_STATUSES,
  ACTIVE_STATUSES,
  IO_ALLOWED_STATUSES,
  CASE_PRIORITIES,
  CASE_CATEGORIES,
  REPORT_REVIEW_STATUS,
  INSTRUCTION_STATUS,
  TIMELINE_ACTIONS,
} = require('../models/constants');
const { requireRole } = require('../middleware/auth');
const { scopedCaseFilter, loadCase, requireAssignedIO } = require('../middleware/scope');
const { validate } = require('../middleware/validate');
const { singleDocument, sanitizeFilename } = require('../middleware/upload');
const { HttpError, badRequest, forbidden, notFound, isId, toId, qs, qid, escapeRegex } = require('../utils/http');
const { audit } = require('../utils/audit');
const { STATUS_LABELS } = require('../utils/labels');
const { registrationYear, formatCaseRef, parseCaseRef, sequenceKey } = require('../utils/caseRef');
const { OFFICER_FIELDS } = require('../utils/officerIds');

const router = express.Router();

const USER_FIELDS = `${OFFICER_FIELDS} email`;
const CASE_POPULATE = [
  { path: 'policeStation', select: 'name code' },
  { path: 'subdivision', select: 'name code' },
  { path: 'district', select: 'name code' },
  { path: 'assignedIO', select: USER_FIELDS },
  { path: 'assignedSHO', select: USER_FIELDS },
  { path: 'createdBy', select: USER_FIELDS },
];

const SORTABLE = {
  caseRef: 'caseRef',
  title: 'title',
  category: 'category',
  registrationDate: 'registrationDate',
  status: 'status',
  lastActivityAt: 'lastActivityAt',
};

const isClosed = (c) => CLOSED_STATUSES.includes(c.status);

// Works for both raw ObjectIds and populated sub-documents.
const idOf = (v) => (v && v._id ? String(v._id) : String(v));

function permissionsFor(user, c) {
  const isSHO = user.role === ROLES.SHO && idOf(user.policeStation) === idOf(c.policeStation);
  const isAssignedIO = user.role === ROLES.IO && !!c.assignedIO && idOf(c.assignedIO) === idOf(user._id);
  const open = !isClosed(c);
  return {
    readOnly: !isSHO && !isAssignedIO,
    canEdit: isSHO,
    canAssign: isSHO && open,
    canReview: isSHO,
    canInstruct: isSHO && open && !!c.assignedIO,
    canSubmitProgress: isAssignedIO && open,
    canRespond: isAssignedIO,
    canUpload: (isSHO || isAssignedIO) && open,
    allowedStatuses: isSHO ? CASE_STATUSES.filter((s) => s !== CASE_STATUS.PENDING_ASSIGNMENT || !c.assignedIO) : isAssignedIO && open ? IO_ALLOWED_STATUSES : [],
  };
}

async function touch(caseDoc, extra = {}) {
  Object.assign(caseDoc, extra, { lastActivityAt: new Date() });
  await caseDoc.save();
}

/* ============================== LIST ============================== */

async function buildListFilter(req) {
  const filter = await scopedCaseFilter(req);

  const status = qs(req, 'status');
  if (status) {
    const list = status.split(',').filter((s) => CASE_STATUSES.includes(s));
    if (!list.length) throw badRequest('Invalid status filter');
    filter.status = { $in: list };
  }
  const state = qs(req, 'state');
  if (state === 'active') filter.status = { $in: ACTIVE_STATUSES };
  if (state === 'completed') filter.status = { $in: CLOSED_STATUSES };

  const category = qs(req, 'category');
  if (category) {
    if (!CASE_CATEGORIES.includes(category)) throw badRequest('Invalid category filter');
    filter.category = category;
  }

  const io = qs(req, 'io');
  // All narrowing is pushed into $and so it can never overwrite a scope key.
  if (io === 'unassigned') filter.$and = [...(filter.$and || []), { assignedIO: null }];
  else if (io) {
    if (!isId(io)) throw badRequest('Invalid IO filter');
    // ANDed with scope: an IO filtering on another officer simply gets no results.
    filter.$and = [...(filter.$and || []), { assignedIO: toId(io) }];
  }

  const from = qs(req, 'from');
  const to = qs(req, 'to');
  if (from || to) {
    filter.registrationDate = {};
    if (from) {
      const d = new Date(from);
      if (isNaN(d)) throw badRequest('Invalid from date');
      filter.registrationDate.$gte = d;
    }
    if (to) {
      const d = new Date(to);
      if (isNaN(d)) throw badRequest('Invalid to date');
      d.setHours(23, 59, 59, 999);
      filter.registrationDate.$lte = d;
    }
  }

  if (qs(req, 'stale') === 'true') {
    const cutoff = new Date(Date.now() - env.STALE_DAYS * 86400000);
    filter.status = { $in: ACTIVE_STATUSES.filter((s) => s !== CASE_STATUS.PENDING_ASSIGNMENT) };
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ lastProgressAt: { $lt: cutoff } }, { lastProgressAt: null, assignedAt: { $lt: cutoff } }] },
    ];
  }

  const search = qs(req, 'search');
  if (search) {
    const rx = new RegExp(escapeRegex(search.slice(0, 100)), 'i');
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ caseRef: rx }, { title: rx }, { description: rx }, { location: rx }] },
    ];
  }
  return filter;
}

router.get('/', async (req, res) => {
  const filter = await buildListFilter(req);
  const sortKey = SORTABLE[qs(req, 'sort') || 'lastActivityAt'] || 'lastActivityAt';
  const order = qs(req, 'order') === 'asc' ? 1 : -1;
  const limit = Math.min(Math.max(parseInt(qs(req, 'limit') || '20', 10) || 20, 1), 100);
  const page = Math.max(parseInt(qs(req, 'page') || '1', 10) || 1, 1);

  const [total, items] = await Promise.all([
    Case.countDocuments(filter),
    Case.find(filter)
      .sort({ ...(sortKey === 'caseRef' && { refYear: order }), [sortKey]: order, _id: order })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(CASE_POPULATE.slice(0, 3))
      .populate('assignedIO', 'name rank')
      .populate('assignedSHO', 'name rank')
      .lean(),
  ]);

  res.json({ items, total, page, limit, pages: Math.max(Math.ceil(total / limit), 1) });
});

/* ============================== CREATE ============================== */

/**
 * Creates a case with the next number for its police station and registration year.
 * The counter increment is atomic, so concurrent requests receive different numbers, and the
 * unique index on police station + caseRef is the final guard. If a counter is ever behind the
 * records on file, it is moved up to the highest number in use and the next number is taken.
 */
async function createNumberedCase(station, fields) {
  const year = registrationYear(fields.registrationDate);
  const key = sequenceKey(station.code, year);
  for (let attempt = 1; ; attempt++) {
    const caseRef = formatCaseRef(await nextSequence(key), year);
    try {
      return await Case.create({ ...fields, caseRef });
    } catch (err) {
      if (err.code !== 11000) throw err;
      if (!err.keyPattern?.policeStation) {
        throw new HttpError(503, 'Case numbering needs a database update. Ask the administrator to run "npm run migrate:case-refs".', 'MIGRATION_REQUIRED');
      }
      if (attempt >= 5) throw err;
      const last = await Case.findOne({ policeStation: station._id, refYear: year }).sort({ caseRef: -1 }).select('caseRef').lean();
      if (last) await Counter.updateOne({ key }, { $max: { seq: parseCaseRef(last.caseRef).seq } });
    }
  }
}

router.post(
  '/',
  requireRole(ROLES.SHO),
  validate([
    body('title').isString().trim().isLength({ min: 5, max: 200 }).withMessage('Title must be 5 to 200 characters'),
    body('category').isIn(CASE_CATEGORIES).withMessage('Select a valid category'),
    body('description').isString().trim().isLength({ min: 10, max: 5000 }).withMessage('Description must be at least 10 characters'),
    body('location').optional({ values: 'falsy' }).isString().trim().isLength({ max: 300 }),
    body('complainantName').optional({ values: 'falsy' }).isString().trim().isLength({ max: 120 }),
    body('priority').optional().isIn(CASE_PRIORITIES), // no longer entered by users; the model supplies a default
    body('registrationDate')
      .isISO8601()
      .withMessage('Registration date is required')
      .custom((v) => new Date(v) <= new Date(Date.now() + 60000))
      .withMessage('Registration date cannot be in the future'),
    body('assignedIO').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid IO'),
    body('remarks').optional({ values: 'falsy' }).isString().trim().isLength({ max: 1000 }),
  ]),
  async (req, res) => {
    const station = await PoliceStation.findById(req.user.policeStation);
    let io = null;
    if (req.body.assignedIO) {
      io = await User.findOne({ _id: req.body.assignedIO, role: ROLES.IO, isActive: true });
      if (!io || String(io.policeStation) !== String(station._id)) {
        throw forbidden('The selected IO does not belong to your police station');
      }
    }

    const caseDoc = await createNumberedCase(station, {
      title: req.body.title,
      category: req.body.category,
      description: req.body.description,
      location: req.body.location,
      complainantName: req.body.complainantName,
      priority: req.body.priority,
      registrationDate: new Date(req.body.registrationDate),
      policeStation: station._id,
      subdivision: station.subdivision,
      district: station.district,
      createdBy: req.user._id,
      assignedSHO: req.user._id,
      status: CASE_STATUS.PENDING_ASSIGNMENT,
    });
    await audit(req, 'CASE_CREATED', {
      entityType: 'Case',
      entityId: caseDoc._id,
      caseDoc,
      summary: `Internal case record ${caseDoc.caseRef} created`,
    });

    if (io) await assignCase(req, caseDoc, io, req.body.remarks || 'Assigned at case creation');

    const out = await Case.findById(caseDoc._id).populate(CASE_POPULATE);
    res.status(201).json({ case: out });
  }
);

/* ============================== DETAIL ============================== */

router.get('/:caseId', loadCase, async (req, res) => {
  const c = await Case.findById(req.caseDoc._id).populate(CASE_POPULATE).lean();
  const [reports, pendingReports, openInstructions, documents, assignments] = await Promise.all([
    ProgressReport.countDocuments({ case: c._id }),
    ProgressReport.countDocuments({ case: c._id, reviewStatus: REPORT_REVIEW_STATUS.PENDING }),
    SupervisoryInstruction.countDocuments({ case: c._id, status: { $in: [INSTRUCTION_STATUS.OPEN] }, type: { $in: ['INSTRUCTION', 'ACTION_REQUEST'] } }),
    Document.countDocuments({ case: c._id }),
    CaseAssignment.countDocuments({ case: c._id }),
  ]);
  res.json({
    case: c,
    counts: { reports, pendingReports, openInstructions, documents, assignments },
    permissions: permissionsFor(req.user, c),
  });
});

router.patch(
  '/:caseId',
  requireRole(ROLES.SHO),
  loadCase,
  validate([
    body('title').optional().isString().trim().isLength({ min: 5, max: 200 }),
    body('category').optional().isIn(CASE_CATEGORIES),
    body('description').optional().isString().trim().isLength({ min: 10, max: 5000 }),
    body('location').optional().isString().trim().isLength({ max: 300 }),
    body('priority').optional().isIn(CASE_PRIORITIES),
  ]),
  async (req, res) => {
    const changes = {};
    for (const f of ['title', 'category', 'description', 'location', 'priority']) {
      if (req.body[f] !== undefined && req.body[f] !== req.caseDoc[f]) {
        changes[f] = { from: req.caseDoc[f], to: req.body[f] };
        req.caseDoc[f] = req.body[f];
      }
    }
    if (!Object.keys(changes).length) throw badRequest('No changes supplied');
    await touch(req.caseDoc);
    await audit(req, 'CASE_UPDATED', {
      entityType: 'Case',
      entityId: req.caseDoc._id,
      caseDoc: req.caseDoc,
      summary: `Case details updated (${Object.keys(changes).join(', ')})`,
      details: changes,
    });
    res.json({ case: await Case.findById(req.caseDoc._id).populate(CASE_POPULATE) });
  }
);

/* ============================== STATUS ============================== */

router.patch(
  '/:caseId/status',
  requireRole(ROLES.SHO, ROLES.IO),
  loadCase,
  validate([
    body('status').isIn(CASE_STATUSES).withMessage('Invalid status'),
    body('remarks').optional({ values: 'falsy' }).isString().trim().isLength({ max: 1000 }),
  ]),
  async (req, res) => {
    const c = req.caseDoc;
    const { status, remarks } = req.body;
    const perms = permissionsFor(req.user, c);
    if (!perms.allowedStatuses.includes(status)) {
      throw forbidden(`You are not permitted to set this case to "${STATUS_LABELS[status]}"`);
    }
    if (status === c.status) throw badRequest('Case already has this status');
    if (status !== CASE_STATUS.PENDING_ASSIGNMENT && !c.assignedIO && !CLOSED_STATUSES.includes(status)) {
      throw badRequest('Assign an IO before moving the case into investigation');
    }
    const from = c.status;
    await touch(c, {
      status,
      completedAt: CLOSED_STATUSES.includes(status) ? c.completedAt || new Date() : null,
    });
    await audit(req, 'STATUS_CHANGED', {
      entityType: 'Case',
      entityId: c._id,
      caseDoc: c,
      summary: `Status changed: ${STATUS_LABELS[from]} → ${STATUS_LABELS[status]}`,
      details: { from, to: status, remarks },
    });
    res.json({ case: await Case.findById(c._id).populate(CASE_POPULATE) });
  }
);

/* ============================== ASSIGNMENT ============================== */

async function assignCase(req, caseDoc, io, remarks) {
  const previousIO = caseDoc.assignedIO;
  const type = previousIO ? 'REASSIGN' : 'ASSIGN';
  const record = await CaseAssignment.create({
    case: caseDoc._id,
    policeStation: caseDoc.policeStation,
    previousIO: previousIO || undefined,
    newIO: io._id,
    assignedBy: req.user._id,
    type,
    remarks,
    assignedAt: new Date(),
  });
  // Open instructions follow the case to the new IO.
  if (previousIO) {
    await SupervisoryInstruction.updateMany(
      { case: caseDoc._id, issuedTo: previousIO, status: { $ne: INSTRUCTION_STATUS.CLOSED } },
      { $set: { issuedTo: io._id } }
    );
  }
  await touch(caseDoc, {
    assignedIO: io._id,
    assignedSHO: req.user._id,
    assignedAt: new Date(),
    status: caseDoc.status === CASE_STATUS.PENDING_ASSIGNMENT ? CASE_STATUS.ASSIGNED : caseDoc.status,
  });
  let prevName = '';
  if (previousIO) {
    const p = await User.findById(previousIO).select('name rank');
    prevName = p ? `${p.rank} ${p.name}` : '';
  }
  await audit(req, type === 'ASSIGN' ? 'CASE_ASSIGNED' : 'CASE_REASSIGNED', {
    entityType: 'CaseAssignment',
    entityId: record._id,
    caseDoc,
    summary:
      type === 'ASSIGN'
        ? `Assigned to ${io.rank} ${io.name}`
        : `Reassigned from ${prevName} to ${io.rank} ${io.name}`,
    details: { previousIO, newIO: io._id, remarks },
  });
  return record;
}

router.post(
  '/:caseId/assign',
  requireRole(ROLES.SHO),
  loadCase,
  validate([
    body('ioId').isMongoId().withMessage('Select an Investigating Officer'),
    body('remarks').isString().trim().isLength({ min: 3, max: 1000 }).withMessage('Assignment remarks are required'),
  ]),
  async (req, res) => {
    const c = req.caseDoc;
    if (isClosed(c)) throw badRequest('Closed or completed cases cannot be reassigned');
    const io = await User.findOne({ _id: toId(req.body.ioId), role: ROLES.IO, isActive: true });
    if (!io) throw badRequest('Selected officer is not an active Investigating Officer');
    // Integrity rule: the IO must belong to the case's station, which is the SHO's station.
    if (
      String(io.policeStation) !== String(c.policeStation) ||
      String(io.policeStation) !== String(req.user.policeStation)
    ) {
      await audit(req, 'ACCESS_DENIED', {
        caseDoc: c,
        summary: `Attempt to assign ${c.caseRef} to an IO from another police station`,
      });
      throw forbidden('Cases can only be assigned to IOs of the same police station');
    }
    if (c.assignedIO && String(c.assignedIO) === String(io._id)) {
      throw badRequest('The case is already assigned to this officer');
    }
    const record = await assignCase(req, c, io, req.body.remarks);
    res.status(201).json({
      assignment: await CaseAssignment.findById(record._id).populate('previousIO newIO assignedBy', OFFICER_FIELDS),
      case: await Case.findById(c._id).populate(CASE_POPULATE),
    });
  }
);

router.get('/:caseId/assignments', loadCase, async (req, res) => {
  const items = await CaseAssignment.find({ case: req.caseDoc._id })
    .sort({ assignedAt: 1 })
    .populate('previousIO newIO assignedBy', OFFICER_FIELDS)
    .lean();
  res.json({ items });
});

/* ============================== PROGRESS REPORTS ============================== */

router.get('/:caseId/progress', loadCase, async (req, res) => {
  const items = await ProgressReport.find({ case: req.caseDoc._id })
    .sort({ submittedAt: 1, reportNumber: 1 })
    .populate('submittedBy reviewedBy', 'name rank badgeNumber')
    .populate('documents', 'originalName mimeType size uploadedAt')
    .lean();
  res.json({ items });
});

async function storeDocument(req, caseDoc, { progressReport, description } = {}) {
  if (!req.file) return null;
  const doc = await Document.create({
    case: caseDoc._id,
    policeStation: caseDoc.policeStation,
    progressReport,
    uploadedBy: req.user._id,
    originalName: sanitizeFilename(req.file.originalname),
    storedName: req.file.filename,
    mimeType: req.file.mimetype,
    size: req.file.size,
    description,
    uploadedAt: new Date(),
  });
  req.fileKept = true;
  await audit(req, 'DOCUMENT_UPLOADED', {
    entityType: 'Document',
    entityId: doc._id,
    caseDoc,
    summary: `Document uploaded: ${doc.originalName}`,
  });
  return doc;
}

router.post(
  '/:caseId/progress',
  requireRole(ROLES.IO),
  loadCase,
  requireAssignedIO,
  singleDocument,
  validate([
    body('actionDate')
      .isISO8601()
      .withMessage('Date and time of action is required')
      .custom((v) => new Date(v) <= new Date(Date.now() + 60000))
      .withMessage('Action date cannot be in the future'),
    body('actionTaken').isString().trim().isLength({ min: 3, max: 300 }).withMessage('Action taken is required'),
    body('description').isString().trim().isLength({ min: 10, max: 5000 }).withMessage('Progress description must be at least 10 characters'),
    body('observations').optional({ values: 'falsy' }).isString().trim().isLength({ max: 3000 }),
    body('nextSteps').optional({ values: 'falsy' }).isString().trim().isLength({ max: 3000 }),
    body('documentDescription').optional({ values: 'falsy' }).isString().trim().isLength({ max: 500 }),
  ]),
  async (req, res) => {
    const c = req.caseDoc;
    if (isClosed(c)) throw badRequest('Progress cannot be reported on a completed or closed case');
    const last = await ProgressReport.findOne({ case: c._id }).sort({ reportNumber: -1 }).select('reportNumber');
    const report = await ProgressReport.create({
      case: c._id,
      policeStation: c.policeStation,
      submittedBy: req.user._id,
      reportNumber: (last ? last.reportNumber : 0) + 1,
      actionDate: new Date(req.body.actionDate),
      actionTaken: req.body.actionTaken,
      description: req.body.description,
      observations: req.body.observations,
      nextSteps: req.body.nextSteps,
      submittedAt: new Date(),
    });
    const doc = await storeDocument(req, c, {
      progressReport: report._id,
      description: req.body.documentDescription || `Attachment to progress report #${report.reportNumber}`,
    });
    if (doc) {
      report.documents.push(doc._id);
      await report.save();
    }
    const from = c.status;
    await touch(c, { status: CASE_STATUS.AWAITING_REVIEW, lastProgressAt: new Date() });
    await audit(req, 'PROGRESS_REPORT_SUBMITTED', {
      entityType: 'ProgressReport',
      entityId: report._id,
      caseDoc: c,
      summary: `Progress report #${report.reportNumber} submitted: ${report.actionTaken}`,
    });
    if (from !== CASE_STATUS.AWAITING_REVIEW) {
      await audit(req, 'STATUS_CHANGED', {
        entityType: 'Case',
        entityId: c._id,
        caseDoc: c,
        summary: `Status changed: ${STATUS_LABELS[from]} → ${STATUS_LABELS[CASE_STATUS.AWAITING_REVIEW]}`,
        details: { from, to: CASE_STATUS.AWAITING_REVIEW, auto: true },
      });
    }
    res.status(201).json({
      report: await ProgressReport.findById(report._id)
        .populate('submittedBy', 'name rank badgeNumber')
        .populate('documents', 'originalName mimeType size uploadedAt'),
    });
  }
);

/* ============================== SUPERVISORY REVIEW ============================== */

router.post(
  '/:caseId/progress/:reportId/review',
  requireRole(ROLES.SHO),
  loadCase,
  validate([
    body('decision').isIn([REPORT_REVIEW_STATUS.REVIEWED, REPORT_REVIEW_STATUS.ACTION_REQUESTED]).withMessage('Select a review decision'),
    body('remarks').isString().trim().isLength({ min: 3, max: 3000 }).withMessage('Review remarks are required'),
    body('instruction')
      .if(body('decision').equals(REPORT_REVIEW_STATUS.ACTION_REQUESTED))
      .isString()
      .trim()
      .isLength({ min: 5, max: 3000 })
      .withMessage('Describe the additional action required'),
    body('dueDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid due date'),
  ]),
  async (req, res) => {
    const c = req.caseDoc;
    if (!isId(req.params.reportId)) throw notFound('Progress report not found');
    const report = await ProgressReport.findOne({ _id: toId(req.params.reportId), case: c._id });
    if (!report) throw notFound('Progress report not found');
    if (report.reviewStatus !== REPORT_REVIEW_STATUS.PENDING) throw badRequest('This report has already been reviewed');

    const { decision, remarks, instruction, dueDate } = req.body;
    report.reviewStatus = decision;
    report.reviewedBy = req.user._id;
    report.reviewedAt = new Date();
    report.reviewRemarks = remarks;
    await report.save();

    const actionRequested = decision === REPORT_REVIEW_STATUS.ACTION_REQUESTED;
    const entry = await SupervisoryInstruction.create({
      case: c._id,
      policeStation: c.policeStation,
      progressReport: report._id,
      type: actionRequested ? 'ACTION_REQUEST' : 'REVIEW',
      message: actionRequested ? `${remarks}\n\nAction required: ${instruction}` : remarks,
      issuedBy: req.user._id,
      issuedTo: c.assignedIO,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      status: actionRequested ? INSTRUCTION_STATUS.OPEN : INSTRUCTION_STATUS.CLOSED,
      issuedAt: new Date(),
    });

    const remainingPending = await ProgressReport.countDocuments({ case: c._id, reviewStatus: REPORT_REVIEW_STATUS.PENDING });
    const from = c.status;
    let to = from;
    if (!isClosed(c)) {
      if (actionRequested) to = CASE_STATUS.ACTION_REQUIRED;
      else if (remainingPending === 0 && from === CASE_STATUS.AWAITING_REVIEW) to = CASE_STATUS.UNDER_INVESTIGATION;
    }
    await touch(c, { status: to });

    await audit(req, actionRequested ? 'ACTION_REQUESTED' : 'REPORT_REVIEWED', {
      entityType: 'ProgressReport',
      entityId: report._id,
      caseDoc: c,
      summary: actionRequested
        ? `Report #${report.reportNumber} reviewed, additional action requested`
        : `Report #${report.reportNumber} reviewed and accepted`,
      details: { instructionId: entry._id },
    });
    if (to !== from) {
      await audit(req, 'STATUS_CHANGED', {
        entityType: 'Case',
        entityId: c._id,
        caseDoc: c,
        summary: `Status changed: ${STATUS_LABELS[from]} → ${STATUS_LABELS[to]}`,
        details: { from, to, auto: true },
      });
    }
    res.json({ report, instruction: entry });
  }
);

/* ============================== INSTRUCTIONS / COMMENTS ============================== */

router.get('/:caseId/instructions', loadCase, async (req, res) => {
  const items = await SupervisoryInstruction.find({ case: req.caseDoc._id })
    .sort({ issuedAt: 1 })
    .populate('issuedBy issuedTo responses.by', 'name rank badgeNumber role')
    .populate('progressReport', 'reportNumber actionTaken')
    .lean();
  res.json({ items });
});

router.post(
  '/:caseId/instructions',
  requireRole(ROLES.SHO),
  loadCase,
  validate([
    body('type').isIn(['COMMENT', 'INSTRUCTION']).withMessage('Type must be COMMENT or INSTRUCTION'),
    body('message').isString().trim().isLength({ min: 3, max: 3000 }).withMessage('Message is required'),
    body('dueDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid due date'),
    body('progressReport').optional({ values: 'falsy' }).isMongoId(),
  ]),
  async (req, res) => {
    const c = req.caseDoc;
    if (!c.assignedIO) throw badRequest('Assign an IO before issuing instructions');
    if (isClosed(c) && req.body.type === 'INSTRUCTION') throw badRequest('Instructions cannot be issued on a closed case');
    let reportId;
    if (req.body.progressReport) {
      const r = await ProgressReport.exists({ _id: toId(req.body.progressReport), case: c._id });
      if (!r) throw badRequest('Progress report does not belong to this case');
      reportId = r._id;
    }
    const isInstruction = req.body.type === 'INSTRUCTION';
    const entry = await SupervisoryInstruction.create({
      case: c._id,
      policeStation: c.policeStation,
      progressReport: reportId,
      type: req.body.type,
      message: req.body.message,
      issuedBy: req.user._id,
      issuedTo: c.assignedIO,
      dueDate: req.body.dueDate ? new Date(req.body.dueDate) : undefined,
      status: isInstruction ? INSTRUCTION_STATUS.OPEN : INSTRUCTION_STATUS.CLOSED,
      issuedAt: new Date(),
    });
    await touch(c);
    await audit(req, isInstruction ? 'INSTRUCTION_ISSUED' : 'COMMENT_ADDED', {
      entityType: 'SupervisoryInstruction',
      entityId: entry._id,
      caseDoc: c,
      summary: isInstruction ? `Instruction issued: ${entry.message.slice(0, 120)}` : `Comment added: ${entry.message.slice(0, 120)}`,
    });
    res.status(201).json({
      instruction: await SupervisoryInstruction.findById(entry._id).populate('issuedBy issuedTo', 'name rank badgeNumber role'),
    });
  }
);

async function loadInstruction(req) {
  if (!isId(req.params.instructionId)) throw notFound('Instruction not found');
  const ins = await SupervisoryInstruction.findOne({ _id: toId(req.params.instructionId), case: req.caseDoc._id });
  if (!ins) throw notFound('Instruction not found');
  return ins;
}

router.post(
  '/:caseId/instructions/:instructionId/respond',
  requireRole(ROLES.IO),
  loadCase,
  requireAssignedIO,
  validate([body('message').isString().trim().isLength({ min: 3, max: 3000 }).withMessage('Response is required')]),
  async (req, res) => {
    const ins = await loadInstruction(req);
    if (!['INSTRUCTION', 'ACTION_REQUEST'].includes(ins.type)) throw badRequest('Only instructions can be responded to');
    if (ins.status === INSTRUCTION_STATUS.CLOSED) throw badRequest('This instruction has been closed by the SHO');
    ins.responses.push({ by: req.user._id, message: req.body.message, at: new Date() });
    ins.status = INSTRUCTION_STATUS.RESPONDED;
    await ins.save();
    await touch(req.caseDoc);
    await audit(req, 'INSTRUCTION_RESPONDED', {
      entityType: 'SupervisoryInstruction',
      entityId: ins._id,
      caseDoc: req.caseDoc,
      summary: `IO responded to instruction: ${req.body.message.slice(0, 120)}`,
    });
    res.json({ instruction: await SupervisoryInstruction.findById(ins._id).populate('issuedBy issuedTo responses.by', 'name rank badgeNumber role') });
  }
);

router.post(
  '/:caseId/instructions/:instructionId/close',
  requireRole(ROLES.SHO),
  loadCase,
  async (req, res) => {
    const ins = await loadInstruction(req);
    if (ins.status === INSTRUCTION_STATUS.CLOSED) throw badRequest('Instruction is already closed');
    ins.status = INSTRUCTION_STATUS.CLOSED;
    ins.closedAt = new Date();
    await ins.save();
    await touch(req.caseDoc);
    await audit(req, 'INSTRUCTION_CLOSED', {
      entityType: 'SupervisoryInstruction',
      entityId: ins._id,
      caseDoc: req.caseDoc,
      summary: 'Instruction marked as complied with and closed',
    });
    res.json({ instruction: ins });
  }
);

/* ============================== DOCUMENTS ============================== */

router.get('/:caseId/documents', loadCase, async (req, res) => {
  const items = await Document.find({ case: req.caseDoc._id })
    .sort({ uploadedAt: -1 })
    .populate('uploadedBy', 'name rank role')
    .populate('progressReport', 'reportNumber')
    .select('-storedName')
    .lean();
  res.json({ items });
});

router.post(
  '/:caseId/documents',
  requireRole(ROLES.SHO, ROLES.IO),
  loadCase,
  (req, res, next) => {
    const p = permissionsFor(req.user, req.caseDoc);
    if (!p.canUpload) return next(forbidden('You may not upload documents to this case'));
    next();
  },
  singleDocument,
  validate([body('description').optional({ values: 'falsy' }).isString().trim().isLength({ max: 500 })]),
  async (req, res) => {
    if (!req.file) throw badRequest('Choose a file to upload');
    const doc = await storeDocument(req, req.caseDoc, { description: req.body.description });
    await touch(req.caseDoc);
    const out = doc.toObject();
    delete out.storedName;
    res.status(201).json({ document: out });
  }
);

router.get('/:caseId/documents/:docId/download', loadCase, async (req, res) => {
  if (!isId(req.params.docId)) throw notFound('Document not found');
  const doc = await Document.findOne({ _id: toId(req.params.docId), case: req.caseDoc._id });
  if (!doc) throw notFound('Document not found');
  const filePath = path.join(env.UPLOAD_DIR, path.basename(doc.storedName));
  if (!fs.existsSync(filePath)) throw notFound('File is no longer available on the server');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.download(filePath, doc.originalName);
});

/* ============================== TIMELINE ============================== */

router.get('/:caseId/timeline', loadCase, async (req, res) => {
  const items = await AuditLog.find({ case: req.caseDoc._id, action: { $in: TIMELINE_ACTIONS } })
    .sort({ at: 1, _id: 1 })
    .select('action summary userName role at details')
    .lean();
  res.json({ items });
});

module.exports = router;
module.exports.assignCase = assignCase;
