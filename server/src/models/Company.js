import mongoose from 'mongoose';

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    legalName: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: 12,
    },
    businessCategory: {
      type: String,
      trim: true,
      default: 'General Enterprise',
    },
    tagline: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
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
    website: {
      type: String,
      trim: true,
      default: '',
    },
    assets: {
      logoUrl: { type: String, default: '' },
      letterheadBgUrl: { type: String, default: '' },
      headerImageUrl: { type: String, default: '' },
      footerText: { type: String, default: '' },
      stampUrl: { type: String, default: '' },
      signatureUrl: { type: String, default: '' },
      signatoryName: { type: String, default: 'Authorized Signatory' },
      signatoryDesignation: { type: String, default: 'HR Manager / Director' },
    },
    theme: {
      primaryColor: { type: String, default: '#0f2d52' },
      secondaryColor: { type: String, default: '#1e40af' },
      accentColor: { type: String, default: '#d97706' },
    },
    numberingPrefix: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    nextSequenceNumber: {
      type: Number,
      default: 1001,
      min: 1,
    },
    verificationDomain: {
      type: String,
      trim: true,
      default: '',
    },
    qrSettings: {
      foreground: { type: String, default: '#0f172a' },
      background: { type: String, default: '#ffffff' },
      size: { type: Number, default: 180 },
      errorCorrectionLevel: { type: String, enum: ['L', 'M', 'Q', 'H'], default: 'M' },
    },
    securityPreferences: {
      maskEmployeeId: { type: Boolean, default: true },
      maskPhone: { type: Boolean, default: true },
      maskEmail: { type: Boolean, default: true },
      showDepartmentOnVerify: { type: Boolean, default: true },
      defaultIdValidityMonths: { type: Number, default: 12, min: 1, max: 120 },
    },
    emailConfig: {
      enabled: { type: Boolean, default: false },
      providerName: { type: String, default: 'SMTP' },
      host: { type: String, default: '' },
      port: { type: Number, default: 587 },
      secure: { type: Boolean, default: false },
      user: { type: String, default: '' },
      encryptedPass: { type: String, default: '' },
      fromName: { type: String, default: '' },
      fromEmail: { type: String, default: '' },
      defaultSubjectTemplate: {
        type: String,
        default: '{{document.title}} - {{company.name}} ({{document.number}})',
      },
      defaultMessageTemplate: {
        type: String,
        default:
          'Dear {{employee.fullName}},\n\nPlease find attached your {{document.title}} (Ref: {{document.number}}) issued by {{company.legalName}}.\n\nRegards,\nHR Department\n{{company.legalName}}',
      },
    },
    whatsappConfig: {
      mode: {
        type: String,
        enum: ['desktop_web', 'business_api'],
        default: 'desktop_web',
      },
      businessPhoneNumberId: { type: String, default: '' },
      wabaId: { type: String, default: '' },
      encryptedAccessToken: { type: String, default: '' },
      defaultTemplateName: { type: String, default: 'hr_document_notice' },
      countryCode: { type: String, default: '91' },
      defaultMessageTemplate: {
        type: String,
        default:
          'Hello {{employee.fullName}}, your {{document.title}} (Ref: {{document.number}}) from {{company.legalName}} is ready. Please check the attached PDF.',
      },
    },
    salaryConfig: {
      workingDaysPerMonth: { type: Number, default: 26, min: 1, max: 31 },
      pfPercent: { type: Number, default: 0, min: 0, max: 50 },
      esicPercent: { type: Number, default: 0, min: 0, max: 20 },
      professionalTax: { type: Number, default: 0, min: 0 },
      currencySymbol: { type: String, default: 'INR' },
    },
    status: {
      type: String,
      enum: ['active', 'disabled', 'archived'],
      default: 'active',
    },
  },
  { timestamps: true }
);

companySchema.index({ status: 1 });

export const Company = mongoose.model('Company', companySchema);
