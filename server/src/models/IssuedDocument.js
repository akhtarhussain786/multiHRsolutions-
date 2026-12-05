import mongoose from 'mongoose';
import { DOCUMENT_TYPES } from './DocumentTemplate.js';

const deliveryLogSchema = new mongoose.Schema(
  {
    channel: {
      type: String,
      enum: ['download', 'email', 'whatsapp_web', 'whatsapp_api'],
      required: true,
    },
    recipient: {
      type: String,
      default: '',
    },
    subject: {
      type: String,
      default: '',
    },
    messagePreview: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['completed', 'sent_confirmed', 'opened_client', 'not_confirmed', 'failed'],
      required: true,
    },
    providerResponse: {
      type: String,
      default: '',
    },
    attemptedBy: {
      type: String,
      required: true,
    },
    attemptedAt: {
      type: Date,
      default: Date.now,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: true }
);

const issuedDocumentSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    employeeObjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },
    documentType: {
      type: String,
      enum: DOCUMENT_TYPES,
      required: true,
      index: true,
    },
    documentNumber: {
      type: String,
      required: true,
      trim: true,
    },
    templateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DocumentTemplate',
      default: null,
    },
    templateVersion: {
      type: Number,
      default: 1,
    },
    jobProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobProfile',
      default: null,
    },
    jobProfileVersion: {
      type: Number,
      default: 1,
    },
    issueDate: {
      type: Date,
      default: Date.now,
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    issuedByUsername: {
      type: String,
      required: true,
    },
    reissueOfDocumentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'IssuedDocument',
      default: null,
    },
    reissueReason: {
      type: String,
      default: '',
    },
    versionNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    status: {
      type: String,
      enum: ['issued', 'superseded', 'cancelled'],
      default: 'issued',
    },
    // Immutable frozen snapshot so edits to company/employee/template never corrupt past issued records
    snapshot: {
      company: { type: mongoose.Schema.Types.Mixed, required: true },
      employee: { type: mongoose.Schema.Types.Mixed, required: true },
      overrides: { type: mongoose.Schema.Types.Mixed, default: {} },
      salarySlip: { type: mongoose.Schema.Types.Mixed, default: null },
      verificationToken: { type: String, default: '' },
      verificationUrl: { type: String, default: '' },
      renderedHtml: { type: String, required: true },
      pageFormat: { type: String, enum: ['A4', 'ID_CARD', 'VISITING_CARD'], default: 'A4' },
    },
    pdfFilename: {
      type: String,
      default: '',
    },
    deliveryLogs: [deliveryLogSchema],
  },
  { timestamps: true }
);

issuedDocumentSchema.index({ companyId: 1, documentNumber: 1 }, { unique: true });
issuedDocumentSchema.index({ companyId: 1, createdAt: -1 });

export const IssuedDocument = mongoose.model('IssuedDocument', issuedDocumentSchema);
