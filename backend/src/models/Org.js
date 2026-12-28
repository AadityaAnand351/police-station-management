const { Schema, model } = require('mongoose');

const districtSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  },
  { timestamps: true }
);

const subdivisionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    district: { type: Schema.Types.ObjectId, ref: 'District', required: true, index: true },
  },
  { timestamps: true }
);

const policeStationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    address: { type: String, trim: true },
    subdivision: { type: Schema.Types.ObjectId, ref: 'Subdivision', required: true, index: true },
    district: { type: Schema.Types.ObjectId, ref: 'District', required: true, index: true },
  },
  { timestamps: true }
);

// Keep the denormalised district in step with the subdivision.
policeStationSchema.pre('validate', async function () {
  if (this.isModified('subdivision') || !this.district) {
    const sub = await model('Subdivision').findById(this.subdivision).select('district');
    if (!sub) throw new Error('Subdivision not found for police station');
    this.district = sub.district;
  }
});

const counterSchema = new Schema({
  key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

const District = model('District', districtSchema);
const Subdivision = model('Subdivision', subdivisionSchema);
const PoliceStation = model('PoliceStation', policeStationSchema);
const Counter = model('Counter', counterSchema);

async function nextSequence(key) {
  const c = await Counter.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
  return c.seq;
}

module.exports = { District, Subdivision, PoliceStation, Counter, nextSequence };
