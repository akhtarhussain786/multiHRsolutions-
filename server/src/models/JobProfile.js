import mongoose from 'mongoose';

const clauseSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    category: {
      type: String,
      enum: ['targets', 'conduct', 'compensation', 'confidentiality', 'ip', 'termination', 'general'],
      default: 'general',
    },
    requiresLaborLawReview: { type: Boolean, default: false },
    reviewedByAdmin: { type: Boolean, default: false },
    reviewedAt: { type: Date, default: null },
  },
  { _id: false }
);

const jobProfileSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    department: {
      type: String,
      required: true,
      trim: true,
    },
    summary: {
      type: String,
      default: '',
    },
    defaultPayStructure: {
      basic: { type: Number, default: 15000 },
      hra: { type: Number, default: 5000 },
      conveyance: { type: Number, default: 2000 },
      specialAllowance: { type: Number, default: 3000 },
      incentiveRule: { type: String, default: 'As per approved company target policy' },
    },
    defaultWorkingHours: {
      type: String,
      default: '10:00 AM to 6:30 PM (Monday to Saturday)',
    },
    defaultProbationMonths: {
      type: Number,
      default: 3,
      min: 0,
      max: 24,
    },
    defaultNoticePeriodDays: {
      type: Number,
      default: 30,
      min: 0,
      max: 180,
    },
    defaultLeaveRules: {
      type: String,
      default: '1 paid casual leave per month after confirmation; prior manager approval required.',
    },
    defaultTargets: {
      type: String,
      default: 'Monthly KPI deliverables assigned by Reporting Manager.',
    },
    clauses: [clauseSchema],
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    updatedBy: {
      type: String,
      default: 'system',
    },
  },
  { timestamps: true }
);

jobProfileSchema.index({ companyId: 1, title: 1 });

export const JobProfile = mongoose.model('JobProfile', jobProfileSchema);
