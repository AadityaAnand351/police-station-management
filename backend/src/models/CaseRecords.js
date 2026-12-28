const { Schema, model } = require('mongoose');
const {
  REPORT_REVIEW_STATUS,
  INSTRUCTION_TYPES,
  INSTRUCTION_STATUS,
  AUDIT_ACTIONS,
  ROLES,
} = require('./constants');

const ref = (name, required = false) => ({ type: Schema.Types.ObjectId, ref: name, required });

/* ---------- Assignment history (append-only) ---------- */
const caseAssignmentSchema = new Schema(
  {
    case: ref('Case', true),
    policeStation: ref('PoliceStation', true),
    previousIO: ref('User'),
    newIO: ref('User', true),
    assignedBy: ref('User', true),
    type: { type: String, enum: ['ASSIGN', 'REASSIGN'], required: true },
    remarks: { type: String, trim: true, maxlength: 1000 },
    assignedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
caseAssignmentSchema.index({ case: 1, assignedAt: 1 });
caseAssignmentSchema.index({ policeStation: 1, assignedAt: -1 });

/* ---------- Investigation progress reports (append-only) ---------- */
const progressReportSchema = new Schema(
  {
    case: ref('Case', true),
    policeStation: ref('PoliceStation', true),
    submittedBy: ref('User', true),
    reportNumber: { type: Number, required: true },
    actionDate: { type: Date, required: true },
    actionTaken: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    observations: { type: String, trim: true, maxlength: 3000 },
    nextSteps: { type: String, trim: true, maxlength: 3000 },
    documents: [ref('Document')],
    submittedAt: { type: Date, default: Date.now },
    reviewStatus: {
      type: String,
      enum: Object.values(REPORT_REVIEW_STATUS),
      default: REPORT_REVIEW_STATUS.PENDING,
    },
    reviewedBy: ref('User'),
    reviewedAt: { type: Date },
    reviewRemarks: { type: String, trim: true, maxlength: 3000 },
  },
  { timestamps: true }
);
progressReportSchema.index({ case: 1, submittedAt: 1 });
progressReportSchema.index({ policeStation: 1, reviewStatus: 1 });
progressReportSchema.index({ case: 1, reportNumber: 1 }, { unique: true });

// Historical report content is immutable: only review fields may change after creation.
const IMMUTABLE_REPORT_FIELDS = [
  'actionDate',
  'actionTaken',
  'description',
  'observations',
  'nextSteps',
  'submittedBy',
  'submittedAt',
  'case',
  'reportNumber',
];
progressReportSchema.pre('save', function () {
  if (!this.isNew) {
    const changed = IMMUTABLE_REPORT_FIELDS.filter((f) => this.isModified(f));
    if (changed.length) throw new Error(`Progress report fields are immutable: ${changed.join(', ')}`);
  }
});

/* ---------- Supervisory comments, instructions, reviews ---------- */
const responseSchema = new Schema(
  {
    by: ref('User', true),
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    at: { type: Date, default: Date.now },
  },
  { _id: true }
);

const supervisoryInstructionSchema = new Schema(
  {
    case: ref('Case', true),
    policeStation: ref('PoliceStation', true),
    progressReport: ref('ProgressReport'),
    type: { type: String, enum: INSTRUCTION_TYPES, required: true },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    issuedBy: ref('User', true),
    issuedTo: ref('User'),
    dueDate: { type: Date },
    status: {
      type: String,
      enum: Object.values(INSTRUCTION_STATUS),
      default: INSTRUCTION_STATUS.OPEN,
    },
    responses: [responseSchema],
    issuedAt: { type: Date, default: Date.now },
    closedAt: { type: Date },
  },
  { timestamps: true }
);
supervisoryInstructionSchema.index({ case: 1, issuedAt: 1 });
supervisoryInstructionSchema.index({ issuedTo: 1, status: 1 });
supervisoryInstructionSchema.index({ policeStation: 1, status: 1 });

/* ---------- Documents ---------- */
const documentSchema = new Schema(
  {
    case: ref('Case', true),
    policeStation: ref('PoliceStation', true),
    progressReport: ref('ProgressReport'),
    uploadedBy: ref('User', true),
    originalName: { type: String, required: true, trim: true },
    storedName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    description: { type: String, trim: true, maxlength: 500 },
    uploadedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
documentSchema.index({ case: 1, uploadedAt: -1 });

/* ---------- Audit log (also the source of each case timeline) ---------- */
const auditLogSchema = new Schema({
  user: ref('User'),
  userName: { type: String },
  role: { type: String, enum: [...Object.values(ROLES), null] },
  action: { type: String, enum: AUDIT_ACTIONS, required: true },
  entityType: { type: String },
  entityId: { type: Schema.Types.ObjectId },
  case: ref('Case'),
  policeStation: ref('PoliceStation'),
  summary: { type: String, maxlength: 500 },
  details: { type: Schema.Types.Mixed },
  ip: { type: String },
  at: { type: Date, default: Date.now },
});
auditLogSchema.index({ case: 1, at: 1 });
auditLogSchema.index({ user: 1, at: -1 });
auditLogSchema.index({ action: 1, at: -1 });

module.exports = {
  CaseAssignment: model('CaseAssignment', caseAssignmentSchema),
  ProgressReport: model('ProgressReport', progressReportSchema),
  SupervisoryInstruction: model('SupervisoryInstruction', supervisoryInstructionSchema),
  Document: model('Document', documentSchema),
  AuditLog: model('AuditLog', auditLogSchema),
};
