import mongoose from 'mongoose';

export const DOCUMENT_TYPES = [
  'offer_letter',
  'appointment_letter',
  'salary_slip',
  'employee_id_card',
  'visiting_card',
  'experience_letter',
  'relieving_letter',
  'termination_letter',
];

const documentTemplateSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    documentType: {
      type: String,
      enum: DOCUMENT_TYPES,
      required: true,
    },
    jobProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobProfile',
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    subjectLine: {
      type: String,
      default: '',
    },
    salutation: {
      type: String,
      default: 'Dear {{employee.fullName}},',
    },
    introParagraph: {
      type: String,
      default: '',
    },
    bodyTemplate: {
      type: String,
      default: '',
    },
    closingParagraph: {
      type: String,
      default: '',
    },
    footerNote: {
      type: String,
      default: 'This is a system-generated HR document bearing authorized seal & signature.',
    },
    cardLayout: {
      orientation: { type: String, enum: ['portrait', 'landscape'], default: 'portrait' },
      accentStyle: { type: String, enum: ['header_band', 'left_stripe', 'minimal'], default: 'header_band' },
      showDepartment: { type: Boolean, default: true },
      showValidity: { type: Boolean, default: true },
      showEmergencyContact: { type: Boolean, default: true },
      backInstructions: {
        type: String,
        default:
          'This card is the property of {{company.legalName}}. If found, please return to the office address or scan QR code to verify status.',
      },
    },
    requiresLaborLawReview: {
      type: Boolean,
      default: false,
    },
    isApproved: {
      type: Boolean,
      default: true,
    },
    laborLawReviewedBy: {
      type: String,
      default: '',
    },
    laborLawReviewedAt: {
      type: Date,
      default: null,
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

documentTemplateSchema.index({ companyId: 1, documentType: 1, jobProfileId: 1 });

export const DocumentTemplate = mongoose.model('DocumentTemplate', documentTemplateSchema);
