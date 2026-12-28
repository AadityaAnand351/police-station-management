const { Schema, model } = require('mongoose');
const bcrypt = require('bcryptjs');
const { ROLES } = require('./constants');

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(ROLES), required: true },
    rank: { type: String, required: true, trim: true },
    badgeNumber: { type: String, required: true, unique: true, trim: true },
    // Personnel identifiers, for display only. A Belt Number depends on rank, so some officers have none.
    beltNumber: { type: String, trim: true, maxlength: 20 },
    pisNumber: { type: String, trim: true, maxlength: 20 },
    phone: { type: String, trim: true },
    district: { type: Schema.Types.ObjectId, ref: 'District', required: true },
    subdivision: { type: Schema.Types.ObjectId, ref: 'Subdivision' },
    policeStation: { type: Schema.Types.ObjectId, ref: 'PoliceStation' },
    isActive: { type: Boolean, default: true },
    // Incremented on logout / password change to invalidate previously issued JWTs.
    tokenVersion: { type: Number, default: 0, select: false },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, policeStation: 1 });
userSchema.index({ role: 1, subdivision: 1 });
userSchema.index({ district: 1 });
// Unique among the officers that have a PIS Number. Accounts without one do not clash.
const PIS_INDEX = [{ pisNumber: 1 }, { unique: true, partialFilterExpression: { pisNumber: { $type: 'string' } } }];
userSchema.index(...PIS_INDEX);
userSchema.statics.PIS_INDEX = PIS_INDEX;

// Organisational integrity: each role must carry the identifiers its scope depends on.
userSchema.pre('validate', function () {
  if ([ROLES.IO, ROLES.SHO].includes(this.role) && (!this.policeStation || !this.subdivision)) {
    this.invalidate('policeStation', 'IO and SHO accounts must belong to a police station');
  }
  if (this.role === ROLES.ACP && !this.subdivision) {
    this.invalidate('subdivision', 'ACP accounts must belong to a subdivision');
  }
});

userSchema.methods.setPassword = async function (plain) {
  this.passwordHash = await bcrypt.hash(plain, 12);
};

userSchema.methods.checkPassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.toSafeJSON = function () {
  const o = this.toObject({ virtuals: false });
  delete o.passwordHash;
  delete o.tokenVersion;
  delete o.__v;
  return o;
};

module.exports = model('User', userSchema);
