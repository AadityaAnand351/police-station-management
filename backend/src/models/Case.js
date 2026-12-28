const { Schema, model } = require('mongoose');
const { CASE_STATUSES, CASE_STATUS, CASE_PRIORITIES, CASE_CATEGORIES } = require('./constants');
const { parseCaseRef } = require('../utils/caseRef');

/**
 * An internal case-tracking record. This is NOT an FIR and is not represented as one.
 * Organisational identifiers (station, subdivision, district) are denormalised onto each case
 * so that every scope check is a single indexed query.
 */
const caseSchema = new Schema(
  {
    // NNNN/YYYY. Numbered per police station and year, so unique only together with the station.
    caseRef: { type: String, required: true, trim: true },
    refYear: { type: Number }, // year part of caseRef, so that lists sort by year and then number
    title: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, enum: CASE_CATEGORIES, required: true },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    location: { type: String, trim: true, maxlength: 300 },
    complainantName: { type: String, trim: true, maxlength: 120 },
    registrationDate: { type: Date, required: true },
    status: { type: String, enum: CASE_STATUSES, default: CASE_STATUS.PENDING_ASSIGNMENT },
    // Not shown in the interface. Kept so that existing records stay intact.
    priority: { type: String, enum: CASE_PRIORITIES, default: 'MEDIUM' },
    priorityRank: { type: Number, default: 2 }, // for sorting: LOW=1 … CRITICAL=4

    policeStation: { type: Schema.Types.ObjectId, ref: 'PoliceStation', required: true },
    subdivision: { type: Schema.Types.ObjectId, ref: 'Subdivision', required: true },
    district: { type: Schema.Types.ObjectId, ref: 'District', required: true },

    assignedIO: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    assignedSHO: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    assignedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },

    lastProgressAt: { type: Date },
    completedAt: { type: Date },
    lastActivityAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

caseSchema.pre('validate', function () {
  this.priorityRank = CASE_PRIORITIES.indexOf(this.priority) + 1;
  this.refYear = parseCaseRef(this.caseRef)?.year;
});

caseSchema.index({ policeStation: 1, caseRef: 1 }, { unique: true });
caseSchema.index({ policeStation: 1, status: 1 });
caseSchema.index({ subdivision: 1, status: 1 });
caseSchema.index({ district: 1, status: 1 });
caseSchema.index({ assignedIO: 1, status: 1 });
caseSchema.index({ registrationDate: -1 });
caseSchema.index({ lastActivityAt: -1 });
caseSchema.index({ category: 1 });

module.exports = model('Case', caseSchema);
