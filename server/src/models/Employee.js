import mongoose from 'mongoose';

const employeeSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    employeeId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    fatherOrGuardianName: {
      type: String,
      required: true,
      trim: true,
    },
    residentialAddress: {
      type: String,
      required: true,
      trim: true,
    },
    mobile: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    photoUrl: {
      type: String,
      default: '',
    },
    signatureUrl: {
      type: String,
      default: '',
    },
    workLocation: {
      type: String,
      trim: true,
      default: '',
    },
    bloodGroup: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    department: {
      type: String,
      required: true,
      trim: true,
    },
    designation: {
      type: String,
      required: true,
      trim: true,
    },
    jobProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobProfile',
      default: null,
    },
    salary: {
      monthlyGross: { type: Number, required: true, min: 0 },
      basic: { type: Number, default: 0, min: 0 },
      hra: { type: Number, default: 0, min: 0 },
      conveyance: { type: Number, default: 0, min: 0 },
      specialAllowance: { type: Number, default: 0, min: 0 },
      otherAllowance: { type: Number, default: 0, min: 0 },
      pfDeduction: { type: Number, default: 0, min: 0 },
      esicDeduction: { type: Number, default: 0, min: 0 },
      professionalTax: { type: Number, default: 0, min: 0 },
      tdsDeduction: { type: Number, default: 0, min: 0 },
    },
    joiningDate: {
      type: Date,
      required: true,
    },
    employmentStatus: {
      type: String,
      enum: ['active', 'probation', 'on_leave', 'resigned', 'terminated', 'inactive'],
      default: 'active',
    },
    authorizedSignatory: {
      type: String,
      required: true,
      trim: true,
    },
    dob: {
      type: Date,
      default: null,
    },
    emergencyContact: {
      type: String,
      trim: true,
      default: '',
    },
    probationMonths: {
      type: Number,
      default: 3,
      min: 0,
    },
    target: {
      type: String,
      default: '',
    },
    incentive: {
      type: String,
      default: '',
    },
    noticePeriodDays: {
      type: Number,
      default: 30,
      min: 0,
    },
    idExpiryDate: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

// Strictly prevent duplicate employee IDs inside the same company while allowing isolation across companies
employeeSchema.index({ companyId: 1, employeeId: 1 }, { unique: true });
employeeSchema.index({ companyId: 1, fullName: 1, department: 1, employmentStatus: 1 });

export const Employee = mongoose.model('Employee', employeeSchema);
