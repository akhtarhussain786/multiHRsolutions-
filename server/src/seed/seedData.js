import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Company } from '../models/Company.js';
import { JobProfile } from '../models/JobProfile.js';
import { DocumentTemplate, DOCUMENT_TYPES } from '../models/DocumentTemplate.js';
import { Employee } from '../models/Employee.js';
import { EmployeeVerificationCard } from '../models/EmployeeVerificationCard.js';
import { generateVerificationToken } from '../utils/crypto.js';
import { env } from '../config/env.js';

function makeSvgDataUri(svg) {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

function companyLogoSvg(initials, primary, accent) {
  return makeSvgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140">
    <rect width="140" height="140" rx="22" fill="${primary}"/>
    <circle cx="112" cy="28" r="14" fill="${accent}"/>
    <text x="70" y="84" text-anchor="middle" font-family="Arial, sans-serif" font-size="44" font-weight="800" fill="#ffffff">${initials}</text>
  </svg>`);
}

function companyStampSvg(legalShort, primary) {
  return makeSvgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140">
    <circle cx="70" cy="70" r="62" fill="none" stroke="${primary}" stroke-width="4" stroke-dasharray="6 3"/>
    <circle cx="70" cy="70" r="46" fill="none" stroke="${primary}" stroke-width="2"/>
    <text x="70" y="64" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="700" fill="${primary}">${legalShort}</text>
    <text x="70" y="83" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="${primary}">AUTHORIZED SEAL</text>
  </svg>`);
}

function signatureSvg(name, primary) {
  return makeSvgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="220" height="70" viewBox="0 0 220 70">
    <path d="M18 48 C42 12, 65 60, 88 26 C102 10, 118 52, 145 32 C164 18, 185 45, 206 28" fill="none" stroke="${primary}" stroke-width="3" stroke-linecap="round"/>
    <text x="110" y="64" text-anchor="middle" font-family="Georgia, serif" font-size="11" fill="#475569">${name}</text>
  </svg>`);
}

const DEFAULT_TEMPLATES_COPY = {
  offer_letter: {
    name: 'Standard Offer Letter',
    subjectLine: 'Offer of Employment - {{employee.designation}}',
    introParagraph:
      'We are pleased to offer you the position of {{employee.designation}} in the {{employee.department}} department at {{company.legalName}}, effective from {{employee.joiningDateFormatted}}.',
    bodyTemplate:
      'Your proposed monthly gross compensation will be {{employee.monthlyGrossFormatted}}. Your standard working hours will be {{employee.workingHours}}. This offer is subject to verification of your submitted documents and acceptance of company policies listed below.',
    closingParagraph:
      'Kindly sign and return a duplicate copy of this offer letter as confirmation of your acceptance. We look forward to welcoming you to {{company.name}}.',
    requiresLaborLawReview: true,
  },
  appointment_letter: {
    name: 'Standard Appointment Letter',
    subjectLine: 'Appointment Letter - {{employee.designation}}',
    introParagraph:
      'Further to your acceptance of our offer, {{company.legalName}} is pleased to appoint you as {{employee.designation}} ({{employee.department}}) with effect from {{employee.joiningDateFormatted}}.',
    bodyTemplate:
      'You will be on probation for {{employee.probationMonths}} month(s) and bound by a notice period of {{employee.noticePeriodDays}} days post confirmation. Your monthly gross remuneration is {{employee.monthlyGrossFormatted}} with working schedule {{employee.workingHours}}.',
    closingParagraph:
      'Please sign below in acknowledgement of the terms, targets, confidentiality, and service conditions.',
    requiresLaborLawReview: true,
  },
  salary_slip: {
    name: 'Monthly Salary Slip',
    subjectLine: 'Salary Slip',
    introParagraph: '',
    bodyTemplate: '',
    closingParagraph: '',
    requiresLaborLawReview: false,
  },
  employee_id_card: {
    name: 'CR80 Employee ID Card (Front & Back)',
    subjectLine: 'Employee Identity Card',
    introParagraph: '',
    bodyTemplate: '',
    closingParagraph: '',
    requiresLaborLawReview: false,
  },
  visiting_card: {
    name: 'Standard Business Visiting Card',
    subjectLine: 'Visiting Card',
    introParagraph: '',
    bodyTemplate: '',
    closingParagraph: '',
    requiresLaborLawReview: false,
  },
  experience_letter: {
    name: 'Experience Certificate',
    subjectLine: 'To Whomsoever It May Concern - Experience Certificate',
    introParagraph:
      'This is to certify that {{employee.fullName}} (Employee ID: {{employee.employeeId}}) worked with {{company.legalName}} as {{employee.designation}} in the {{employee.department}} department.',
    bodyTemplate:
      'Their tenure commenced on {{employee.joiningDateFormatted}}. During their association with us, their conduct, professionalism, and deliverables were satisfactory. We wish them success in all future endeavors.',
    closingParagraph: 'Issued on request for official verification purposes.',
    requiresLaborLawReview: false,
  },
  relieving_letter: {
    name: 'Relieving Letter',
    subjectLine: 'Acceptance of Resignation & Relieving Letter',
    introParagraph:
      'With reference to your resignation, {{company.legalName}} hereby confirms that you have been relieved from your duties as {{employee.designation}}.',
    bodyTemplate:
      'You joined our organization on {{employee.joiningDateFormatted}} and have completed handover of company assets, credentials, and assigned responsibilities.',
    closingParagraph: 'We thank you for your contributions and wish you all the best.',
    requiresLaborLawReview: true,
  },
  termination_letter: {
    name: 'Termination Notice',
    subjectLine: 'Notice of Termination of Employment',
    introParagraph:
      'This letter serves as formal notice regarding the termination of your employment as {{employee.designation}} with {{company.legalName}}.',
    bodyTemplate:
      'Please complete the immediate handover of all company property, documents, and access credentials. Full and final settlement will be processed in accordance with approved company policy and applicable labor laws.',
    closingParagraph: 'Please contact HR for clearance formalities.',
    requiresLaborLawReview: true,
  },
};

const ROLE_BLUEPRINTS = [
  {
    title: 'Marketing Executive / Field Marketing',
    department: 'Marketing & Admissions',
    summary: 'Field outreach, institutional/client visits, monthly admission or sales targets, and incentive tracking.',
    defaultPayStructure: {
      basic: 12000,
      hra: 4000,
      conveyance: 3000,
      specialAllowance: 3000,
      incentiveRule: 'Tiered performance bonus on achieving >=100% of monthly admission/sales target.',
    },
    defaultWorkingHours: '9:30 AM to 6:30 PM (Field & Office Reporting)',
    defaultProbationMonths: 3,
    defaultNoticePeriodDays: 30,
    defaultLeaveRules: '1 casual leave per month post probation; field absence requires prior RSM approval.',
    defaultTargets: 'Minimum 15 verified client/admission conversions and 60 field visits per month.',
    clauses: [
      {
        key: 'targets',
        title: 'Monthly Admission / Sales Targets',
        body: 'Employee must achieve monthly admission/sales targets communicated by management and submit daily field visit DSR logs.',
        category: 'targets',
        requiresLaborLawReview: false,
        reviewedByAdmin: true,
      },
      {
        key: 'field_visits',
        title: 'Field Travel & Expense Verification',
        body: 'Outstation/local field visits must be logged with GPS check-in or verifiable client acknowledgement for conveyance reimbursement.',
        category: 'conduct',
        requiresLaborLawReview: false,
        reviewedByAdmin: true,
      },
      {
        key: 'incentives_withholding',
        title: 'Incentive & Statutory Deduction Review',
        body: 'Performance incentives are calculated on net realized revenue/admissions; any deduction or withholding must comply with applicable labor laws.',
        category: 'compensation',
        requiresLaborLawReview: true,
        reviewedByAdmin: true,
      },
    ],
  },
  {
    title: 'Telecaller',
    department: 'Inside Sales & Counseling',
    summary: 'Outbound/inbound lead calling, CRM disposition logging, counseling follow-ups, and daily call SLAs.',
    defaultPayStructure: {
      basic: 10000,
      hra: 3000,
      conveyance: 1500,
      specialAllowance: 2500,
      incentiveRule: 'Per-conversion incentive after monthly minimum threshold of qualified walk-ins.',
    },
    defaultWorkingHours: '10:00 AM to 6:30 PM (Monday to Saturday)',
    defaultProbationMonths: 3,
    defaultNoticePeriodDays: 15,
    defaultLeaveRules: '1 casual leave per month post confirmation; unplanned absence affects shift adherence.',
    defaultTargets: 'Minimum 80 connected calls/day and timely CRM lead status updates.',
    clauses: [
      {
        key: 'call_sla',
        title: 'Call Expectations & Lead Management',
        body: 'Maintain polite communication, log every call outcome accurately in the CRM, and meet daily connected-call benchmarks.',
        category: 'targets',
        requiresLaborLawReview: false,
        reviewedByAdmin: true,
      },
      {
        key: 'data_privacy',
        title: 'Lead & Candidate Data Confidentiality',
        body: 'Exporting, sharing, or misusing student/client phone numbers outside authorized company systems is strictly prohibited.',
        category: 'confidentiality',
        requiresLaborLawReview: true,
        reviewedByAdmin: true,
      },
    ],
  },
  {
    title: 'Receptionist',
    department: 'Front Office & Administration',
    summary: 'Front-desk visitor hospitality, inquiry routing, register maintenance, and office coordination.',
    defaultPayStructure: {
      basic: 10500,
      hra: 3500,
      conveyance: 1500,
      specialAllowance: 2500,
      incentiveRule: 'Annual attendance & hospitality excellence bonus.',
    },
    defaultWorkingHours: '9:00 AM to 6:00 PM (Rotational Front-Desk Shift)',
    defaultProbationMonths: 3,
    defaultNoticePeriodDays: 30,
    defaultLeaveRules: 'Advance 48-hour leave request required to ensure front-desk shift coverage.',
    defaultTargets: '100% visitor log accuracy, prompt call routing, and courteous front-desk standards.',
    clauses: [
      {
        key: 'front_desk',
        title: 'Front-Desk Duties & Communication Standards',
        body: 'Maintain professional attire, greet visitors courteously, and coordinate inquiries accurately with concerned departments.',
        category: 'conduct',
        requiresLaborLawReview: false,
        reviewedByAdmin: true,
      },
      {
        key: 'shift_timings',
        title: 'Shift Punctuality & Leave Rules',
        body: 'Front-desk opening/closing timings must be strictly respected; shift swaps require manager approval.',
        category: 'general',
        requiresLaborLawReview: false,
        reviewedByAdmin: true,
      },
    ],
  },
  {
    title: 'Android Developer',
    department: 'Engineering & Mobile Apps',
    summary: 'Native Kotlin/Java Android application architecture, API integration, Play Store releases, and bug fixes.',
    defaultPayStructure: {
      basic: 22000,
      hra: 8000,
      conveyance: 3000,
      specialAllowance: 7000,
      incentiveRule: 'Project delivery milestone bonus upon QA sign-off.',
    },
    defaultWorkingHours: '10:00 AM to 7:00 PM (Monday to Friday / Alternate Saturdays)',
    defaultProbationMonths: 3,
    defaultNoticePeriodDays: 45,
    defaultLeaveRules: '1.5 paid leaves per month post confirmation; sprint handover mandatory.',
    defaultTargets: 'On-time sprint deliverables, crash-free rate >=99.5%, and clean code reviews.',
    clauses: [
      {
        key: 'deliverables',
        title: 'Role Deliverables & Code Quality',
        body: 'Deliver clean, well-tested Android builds adhering to sprint deadlines and Git version control standards.',
        category: 'targets',
        requiresLaborLawReview: false,
        reviewedByAdmin: true,
      },
      {
        key: 'ip_assignment',
        title: 'Confidentiality & Intellectual Property',
        body: 'All source code, UI assets, APKs, and documentation created during employment remain the exclusive IP of the company.',
        category: 'ip',
        requiresLaborLawReview: true,
        reviewedByAdmin: true,
      },
    ],
  },
  {
    title: 'Frontend Developer',
    department: 'Web Engineering',
    summary: 'React/TypeScript responsive UI engineering, accessibility, SEO performance, and REST API integration.',
    defaultPayStructure: {
      basic: 20000,
      hra: 7500,
      conveyance: 2500,
      specialAllowance: 6000,
      incentiveRule: 'Quarterly delivery & Core Web Vitals optimization bonus.',
    },
    defaultWorkingHours: '10:00 AM to 7:00 PM',
    defaultProbationMonths: 3,
    defaultNoticePeriodDays: 30,
    defaultLeaveRules: '1.5 paid leaves per month post confirmation.',
    defaultTargets: 'Pixel-accurate responsive UIs, Lighthouse SEO >=95, and zero unresolved regression bugs.',
    clauses: [
      {
        key: 'frontend_ip',
        title: 'Confidentiality & IP Ownership',
        body: 'All frontend repositories, design systems, and client deliverables produced during tenure belong exclusively to the company.',
        category: 'ip',
        requiresLaborLawReview: true,
        reviewedByAdmin: true,
      },
    ],
  },
  {
    title: 'Backend Developer',
    department: 'Web & Cloud Engineering',
    summary: 'Node.js/Express/MongoDB API architecture, security hardening, database optimization, and deployment.',
    defaultPayStructure: {
      basic: 22000,
      hra: 8000,
      conveyance: 3000,
      specialAllowance: 7000,
      incentiveRule: 'System uptime & sprint delivery milestone incentive.',
    },
    defaultWorkingHours: '10:00 AM to 7:00 PM',
    defaultProbationMonths: 3,
    defaultNoticePeriodDays: 45,
    defaultLeaveRules: '1.5 paid leaves per month post confirmation.',
    defaultTargets: 'Secure APIs, automated tests, zero unpatched vulnerabilities, and reliable backups.',
    clauses: [
      {
        key: 'security_ip',
        title: 'Security, Confidentiality & IP Rights',
        body: 'Production credentials, database records, and source code must never be copied to personal devices.',
        category: 'ip',
        requiresLaborLawReview: true,
        reviewedByAdmin: true,
      },
    ],
  },
  {
    title: 'Graphic Designer',
    department: 'Creative & Branding',
    summary: 'Brand identity, admission creatives, print brochures, social media graphics, and UI visual assets.',
    defaultPayStructure: {
      basic: 14000,
      hra: 5000,
      conveyance: 2000,
      specialAllowance: 4000,
      incentiveRule: 'Campaign creative turnaround bonus.',
    },
    defaultWorkingHours: '10:00 AM to 6:30 PM',
    defaultProbationMonths: 3,
    defaultNoticePeriodDays: 30,
    defaultLeaveRules: '1 paid leave per month post confirmation.',
    defaultTargets: 'Brand-consistent print & digital creatives delivered within campaign SLAs.',
    clauses: [
      {
        key: 'creative_ip',
        title: 'Original Work & Copyright Ownership',
        body: 'All editable design files (PSD/AI/Figma) must be stored on company drives and remain company intellectual property.',
        category: 'ip',
        requiresLaborLawReview: true,
        reviewedByAdmin: true,
      },
    ],
  },
  {
    title: 'Video Editor',
    department: 'Media & Production',
    summary: 'Promotional reels, institutional documentaries, motion graphics, and audio-visual post-production.',
    defaultPayStructure: {
      basic: 15000,
      hra: 5000,
      conveyance: 2000,
      specialAllowance: 4000,
      incentiveRule: 'Per-campaign video delivery incentive.',
    },
    defaultWorkingHours: '10:00 AM to 6:30 PM',
    defaultProbationMonths: 3,
    defaultNoticePeriodDays: 30,
    defaultLeaveRules: '1 paid leave per month post confirmation.',
    defaultTargets: 'Weekly edited reels/videos with approved color grading and licensed audio.',
    clauses: [
      {
        key: 'media_ip',
        title: 'Raw Footage & Project File Ownership',
        body: 'All raw media, project timelines, and exported videos are the sole property of the company.',
        category: 'ip',
        requiresLaborLawReview: true,
        reviewedByAdmin: true,
      },
    ],
  },
];

export async function runSeed({ closeConnection = true } = {}) {
  await connectDB();

  const companySpecs = [
    {
      name: 'Yatharth Group of Institution',
      legalName: 'Yatharth Group of Institution',
      slug: 'yatharth-group-of-institution',
      code: 'YGI',
      businessCategory: 'Education & Academic Institutions',
      tagline: 'Empowering Careers Through Quality Education',
      address: 'Main Campus Road, Siwan, Bihar - 841226',
      phone: '+91-98765-41001',
      email: 'hr@yatharthinstitution.in',
      website: 'https://yatharthinstitution.in',
      numberingPrefix: 'YGI/HR/2026/',
      theme: { primaryColor: '#0f2d52', secondaryColor: '#1d4ed8', accentColor: '#d97706' },
      signatoryName: 'Dr. R. K. Verma',
      signatoryDesignation: 'Director - Administration',
      roleFilter: ['Marketing Executive / Field Marketing', 'Telecaller', 'Receptionist', 'Graphic Designer', 'Video Editor'],
    },
    {
      name: 'Yatharth Placement & Staffing Services',
      legalName: 'Yatharth Career & Placement Services Pvt. Ltd.',
      slug: 'yatharth-placement-services',
      code: 'YPS',
      businessCategory: 'Job Placement & Recruitment Services',
      tagline: 'Connecting Skilled Talent With Leading Employers',
      address: '2nd Floor, Station Trade Center, Siwan, Bihar - 841226',
      phone: '+91-98765-42002',
      email: 'talent@yatharthplacements.in',
      website: 'https://yatharthplacements.in',
      numberingPrefix: 'YPS/HR/2026/',
      theme: { primaryColor: '#065f46', secondaryColor: '#059669', accentColor: '#f59e0b' },
      signatoryName: 'Anjali Mishra',
      signatoryDesignation: 'Head - Talent & Operations',
      roleFilter: ['Marketing Executive / Field Marketing', 'Telecaller', 'Receptionist'],
    },
    {
      name: 'Yatharth TechLabs & Web Solutions',
      legalName: 'Yatharth TechLabs & Web Solutions Pvt. Ltd.',
      slug: 'yatharth-techlabs-web',
      code: 'YTW',
      businessCategory: 'IT & Web / Mobile Software Development',
      tagline: 'Engineering Scalable Web, Mobile & Cloud Products',
      address: 'Tech Park Tower B, Sector 62, Noida / Siwan Branch',
      phone: '+91-98765-43003',
      email: 'people@yatharthtechlabs.in',
      website: 'https://yatharthtechlabs.in',
      numberingPrefix: 'YTW/HR/2026/',
      theme: { primaryColor: '#1e1b4b', secondaryColor: '#4338ca', accentColor: '#06b6d4' },
      signatoryName: 'Vikramaditya Singh',
      signatoryDesignation: 'VP Engineering & HR',
      roleFilter: ['Android Developer', 'Frontend Developer', 'Backend Developer', 'Graphic Designer', 'Video Editor', 'Marketing Executive / Field Marketing'],
    },
    {
      name: 'Hotel Siwan Palace',
      legalName: 'Hotel Siwan Palace Hospitality Pvt. Ltd.',
      slug: 'hotel-siwan-palace',
      code: 'HSP',
      businessCategory: 'Hospitality, Banquets & Fine Dining',
      tagline: 'Warm Hospitality & Heritage Comfort in Siwan',
      address: 'Hospitality Square, Gopalganj More, Siwan, Bihar - 841226',
      phone: '+91-98765-44004',
      email: 'hr@hotelsiwanpalace.in',
      website: 'https://hotelsiwanpalace.in',
      numberingPrefix: 'HSP/HR/2026/',
      theme: { primaryColor: '#7c2d12', secondaryColor: '#b45309', accentColor: '#ca8a04' },
      signatoryName: 'Rajeshwar Prasad',
      signatoryDesignation: 'General Manager',
      roleFilter: ['Receptionist', 'Marketing Executive / Field Marketing', 'Telecaller'],
    },
  ];

  const companies = [];
  for (const spec of companySpecs) {
    let comp = await Company.findOne({ code: spec.code });
    if (!comp) {
      comp = await Company.create({
        name: spec.name,
        legalName: spec.legalName,
        slug: spec.slug,
        code: spec.code,
        businessCategory: spec.businessCategory,
        tagline: spec.tagline,
        address: spec.address,
        phone: spec.phone,
        email: spec.email,
        website: spec.website,
        assets: {
          logoUrl: companyLogoSvg(spec.code, spec.theme.primaryColor, spec.theme.accentColor),
          stampUrl: companyStampSvg(spec.code, spec.theme.primaryColor),
          signatureUrl: signatureSvg(spec.signatoryName, spec.theme.primaryColor),
          footerText: `${spec.legalName} | Official HR Record`,
          signatoryName: spec.signatoryName,
          signatoryDesignation: spec.signatoryDesignation,
        },
        theme: spec.theme,
        numberingPrefix: spec.numberingPrefix,
        nextSequenceNumber: 1001,
        verificationDomain: env.publicAppUrl,
        salaryConfig: {
          workingDaysPerMonth: 26,
          pfPercent: spec.code === 'YTW' ? 12 : 0,
          esicPercent: 0,
          professionalTax: 200,
          currencySymbol: 'INR',
        },
      });
    }
    companies.push({ doc: comp, spec });
  }

  // Seed Super Admin (uses SEED_ADMIN_* env vars in production if provided)
  const adminUsername = (process.env.SEED_ADMIN_USERNAME || 'admin').toLowerCase();
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@yatharthgroup.in').toLowerCase();
  const adminPlainPass = process.env.SEED_ADMIN_PASSWORD || 'Admin@2026!';
  const superAdminPass = await bcrypt.hash(adminPlainPass, 12);
  let superAdmin = await User.findOne({ username: adminUsername });
  if (!superAdmin) {
    superAdmin = await User.create({
      username: adminUsername,
      email: adminEmail,
      fullName: 'Group Super Admin',
      passwordHash: superAdminPass,
      role: 'super_admin',
      assignedCompanyIds: companies.map((c) => c.doc._id),
      sessionTimeoutMinutes: 120,
    });
  }

  const shouldSeedDemo = process.env.SEED_DEMO === 'true' || !env.isProd;
  const hspCompany = companies.find((c) => c.spec.code === 'HSP')?.doc;
  if (shouldSeedDemo && hspCompany) {
    const operatorPass = await bcrypt.hash(process.env.SEED_OPERATOR_PASSWORD || 'Operator@2026!', 12);
    const existingOp = await User.findOne({ username: 'siwan_ops' });
    if (!existingOp) {
      await User.create({
        username: 'siwan_ops',
        email: 'ops@hotelsiwanpalace.in',
        fullName: 'Hotel Siwan Palace HR Operator',
        passwordHash: operatorPass,
        role: 'company_operator',
        assignedCompanyIds: [hspCompany._id],
        sessionTimeoutMinutes: 60,
      });
    }
  }

  // Seed Job Profiles & Document Templates per company (strictly isolated)
  for (const { doc: comp, spec } of companies) {
    const profilesForCompany = ROLE_BLUEPRINTS.filter((bp) => spec.roleFilter.includes(bp.title));
    for (const bp of profilesForCompany) {
      const existingProfile = await JobProfile.findOne({ companyId: comp._id, title: bp.title });
      if (!existingProfile) {
        await JobProfile.create({
          companyId: comp._id,
          ...bp,
          updatedBy: 'seed',
        });
      }
    }

    for (const docType of DOCUMENT_TYPES) {
      const existingTpl = await DocumentTemplate.findOne({
        companyId: comp._id,
        documentType: docType,
        jobProfileId: null,
      });
      if (!existingTpl) {
        const copy = DEFAULT_TEMPLATES_COPY[docType];
        await DocumentTemplate.create({
          companyId: comp._id,
          documentType: docType,
          jobProfileId: null,
          name: `${comp.code} - ${copy.name}`,
          subjectLine: copy.subjectLine,
          introParagraph: copy.introParagraph,
          bodyTemplate: copy.bodyTemplate,
          closingParagraph: copy.closingParagraph,
          requiresLaborLawReview: copy.requiresLaborLawReview,
          isApproved: true,
          laborLawReviewedBy: copy.requiresLaborLawReview ? 'admin' : '',
          laborLawReviewedAt: copy.requiresLaborLawReview ? new Date() : null,
          updatedBy: 'seed',
        });
      }
    }
  }

  // Seed realistic employees across all 4 companies + QR verification cards
  const sampleEmployees = [
    {
      companyCode: 'YGI',
      employeeId: 'YGI-EMP-001',
      fullName: 'Rohit Kumar Sharma',
      fatherOrGuardianName: 'Suresh Prasad Sharma',
      residentialAddress: 'Shastri Nagar, Ward 14, Siwan, Bihar - 841226',
      mobile: '9876501234',
      email: 'rohit.sharma@yatharthinstitution.in',
      roleTitle: 'Marketing Executive / Field Marketing',
      joiningDate: '2026-04-01',
      idExpiryDate: '2027-03-31',
      emergencyContact: '9876509999',
      salary: { monthlyGross: 22000, basic: 12000, hra: 4000, conveyance: 3000, specialAllowance: 3000, professionalTax: 200 },
      issueQr: true,
    },
    {
      companyCode: 'YGI',
      employeeId: 'YGI-EMP-002',
      fullName: 'Neha Kumari Gupta',
      fatherOrGuardianName: 'Ramesh Prasad Gupta',
      residentialAddress: 'Babuniya Road, Siwan, Bihar - 841226',
      mobile: '9876501235',
      email: 'neha.gupta@yatharthinstitution.in',
      roleTitle: 'Telecaller',
      joiningDate: '2026-05-10',
      idExpiryDate: '2027-05-09',
      emergencyContact: '9876508888',
      salary: { monthlyGross: 17000, basic: 10000, hra: 3000, conveyance: 1500, specialAllowance: 2500, professionalTax: 200 },
      issueQr: true,
    },
    {
      companyCode: 'YGI',
      employeeId: 'YGI-EMP-003',
      fullName: 'Ankit Raj',
      fatherOrGuardianName: 'Vinod Kumar Singh',
      residentialAddress: 'Mahadeva Mission Compound, Siwan, Bihar - 841226',
      mobile: '9876501236',
      email: 'ankit.raj@yatharthinstitution.in',
      roleTitle: 'Video Editor',
      joiningDate: '2026-06-01',
      idExpiryDate: '2027-05-31',
      emergencyContact: '9876507777',
      salary: { monthlyGross: 26000, basic: 15000, hra: 5000, conveyance: 2000, specialAllowance: 4000, professionalTax: 200 },
      issueQr: false,
    },
    {
      companyCode: 'YPS',
      employeeId: 'YPS-EMP-001',
      fullName: 'Pooja Kumari',
      fatherOrGuardianName: 'Harishankar Tiwari',
      residentialAddress: 'Station Road, Near DAV Mor, Siwan, Bihar - 841226',
      mobile: '9876502201',
      email: 'pooja.tiwari@yatharthplacements.in',
      roleTitle: 'Telecaller',
      joiningDate: '2026-03-15',
      idExpiryDate: '2027-03-14',
      emergencyContact: '9876502299',
      salary: { monthlyGross: 17500, basic: 10000, hra: 3500, conveyance: 1500, specialAllowance: 2500, professionalTax: 200 },
      issueQr: true,
    },
    {
      companyCode: 'YPS',
      employeeId: 'YPS-EMP-002',
      fullName: 'Deepak Kumar Yadav',
      fatherOrGuardianName: 'Ramashray Yadav',
      residentialAddress: 'Rajendra Path, Chapra Road, Siwan, Bihar - 841226',
      mobile: '9876502202',
      email: 'deepak.yadav@yatharthplacements.in',
      roleTitle: 'Marketing Executive / Field Marketing',
      joiningDate: '2026-04-20',
      idExpiryDate: '2027-04-19',
      emergencyContact: '9876502288',
      salary: { monthlyGross: 23000, basic: 12500, hra: 4500, conveyance: 3000, specialAllowance: 3000, professionalTax: 200 },
      issueQr: true,
    },
    {
      companyCode: 'YTW',
      employeeId: 'YTW-DEV-001',
      fullName: 'Priya Kumari',
      fatherOrGuardianName: 'Maheshwar Singh',
      residentialAddress: 'Sector 62, Noida, UP - 201309',
      mobile: '9811122334',
      email: 'priya.kumari@yatharthtechlabs.in',
      roleTitle: 'Backend Developer',
      joiningDate: '2026-06-15',
      idExpiryDate: '2027-06-14',
      emergencyContact: '9811199887',
      salary: { monthlyGross: 40000, basic: 22000, hra: 8000, conveyance: 3000, specialAllowance: 7000, pfDeduction: 2640, professionalTax: 200 },
      issueQr: true,
    },
    {
      companyCode: 'YTW',
      employeeId: 'YTW-DEV-002',
      fullName: 'Aman Verma',
      fatherOrGuardianName: 'Sanjay Verma',
      residentialAddress: 'Indirapuram, Ghaziabad, UP - 201014',
      mobile: '9811122335',
      email: 'aman.verma@yatharthtechlabs.in',
      roleTitle: 'Frontend Developer',
      joiningDate: '2026-07-01',
      idExpiryDate: '2027-06-30',
      emergencyContact: '9811199886',
      salary: { monthlyGross: 36000, basic: 20000, hra: 7500, conveyance: 2500, specialAllowance: 6000, pfDeduction: 2400, professionalTax: 200 },
      issueQr: true,
    },
    {
      companyCode: 'YTW',
      employeeId: 'YTW-DEV-003',
      fullName: 'Saurabh Pandey',
      fatherOrGuardianName: 'Kamleshwar Pandey',
      residentialAddress: 'Kankarbagh, Patna, Bihar - 800020',
      mobile: '9811122336',
      email: 'saurabh.pandey@yatharthtechlabs.in',
      roleTitle: 'Android Developer',
      joiningDate: '2026-07-10',
      idExpiryDate: '2027-07-09',
      emergencyContact: '9811199885',
      salary: { monthlyGross: 40000, basic: 22000, hra: 8000, conveyance: 3000, specialAllowance: 7000, pfDeduction: 2640, professionalTax: 200 },
      issueQr: false,
    },
    {
      companyCode: 'YTW',
      employeeId: 'YTW-DES-004',
      fullName: 'Ritu Sharma',
      fatherOrGuardianName: 'Ashok Sharma',
      residentialAddress: 'Sector 15, Noida, UP - 201301',
      mobile: '9811122337',
      email: 'ritu.sharma@yatharthtechlabs.in',
      roleTitle: 'Graphic Designer',
      joiningDate: '2026-08-01',
      idExpiryDate: '2027-07-31',
      emergencyContact: '9811199884',
      salary: { monthlyGross: 25000, basic: 14000, hra: 5000, conveyance: 2000, specialAllowance: 4000, pfDeduction: 1680, professionalTax: 200 },
      issueQr: false,
    },
    {
      companyCode: 'HSP',
      employeeId: 'HSP-EMP-001',
      fullName: 'Komal Kumari',
      fatherOrGuardianName: 'Dinesh Prasad',
      residentialAddress: 'Gopalganj More, Siwan, Bihar - 841226',
      mobile: '9876504401',
      email: 'komal@hotelsiwanpalace.in',
      roleTitle: 'Receptionist',
      joiningDate: '2026-02-01',
      idExpiryDate: '2027-01-31',
      emergencyContact: '9876504499',
      salary: { monthlyGross: 18000, basic: 10500, hra: 3500, conveyance: 1500, specialAllowance: 2500, professionalTax: 200 },
      issueQr: true,
    },
    {
      companyCode: 'HSP',
      employeeId: 'HSP-EMP-002',
      fullName: 'Manish Kumar Mishra',
      fatherOrGuardianName: 'Umesh Mishra',
      residentialAddress: 'Chitragupta Nagar, Siwan, Bihar - 841226',
      mobile: '9876504402',
      email: 'manish@hotelsiwanpalace.in',
      roleTitle: 'Marketing Executive / Field Marketing',
      joiningDate: '2026-05-05',
      idExpiryDate: '2027-05-04',
      emergencyContact: '9876504488',
      salary: { monthlyGross: 22000, basic: 12000, hra: 4000, conveyance: 3000, specialAllowance: 3000, professionalTax: 200 },
      issueQr: true,
    },
  ];

  if (shouldSeedDemo) {
    for (const item of sampleEmployees) {
    const comp = companies.find((c) => c.spec.code === item.companyCode)?.doc;
    if (!comp) continue;
    const profile = await JobProfile.findOne({ companyId: comp._id, title: item.roleTitle });
    let emp = await Employee.findOne({ companyId: comp._id, employeeId: item.employeeId });
    if (!emp) {
      emp = await Employee.create({
        companyId: comp._id,
        employeeId: item.employeeId,
        fullName: item.fullName,
        fatherOrGuardianName: item.fatherOrGuardianName,
        residentialAddress: item.residentialAddress,
        mobile: item.mobile,
        email: item.email,
        department: profile?.department || 'Operations',
        designation: profile?.title || item.roleTitle,
        jobProfileId: profile?._id || null,
        salary: item.salary,
        joiningDate: new Date(item.joiningDate),
        employmentStatus: 'active',
        authorizedSignatory: comp.assets.signatoryName,
        emergencyContact: item.emergencyContact,
        probationMonths: profile?.defaultProbationMonths ?? 3,
        target: profile?.defaultTargets || '',
        incentive: profile?.defaultPayStructure?.incentiveRule || '',
        noticePeriodDays: profile?.defaultNoticePeriodDays ?? 30,
        idExpiryDate: new Date(item.idExpiryDate),
      });
    }

    if (item.issueQr) {
      const existingCard = await EmployeeVerificationCard.findOne({
        companyId: comp._id,
        employeeObjectId: emp._id,
      });
      if (!existingCard) {
        await EmployeeVerificationCard.create({
          companyId: comp._id,
          employeeObjectId: emp._id,
          employeeIdCode: emp.employeeId,
          verificationToken: generateVerificationToken(),
          status: 'ACTIVE',
          expiresAt: emp.idExpiryDate,
          lastStatusReason: 'Initial Seed ID Issuance',
          lastStatusChangedBy: 'admin',
          statusHistory: [
            {
              status: 'ACTIVE',
              reason: 'Initial Seed ID Issuance',
              changedByUsername: 'admin',
              changedAt: new Date(),
            },
          ],
        });
      }
    }
  }
  }

  console.log('[Seed] Multi-Company HR database seeded successfully.');
  if (closeConnection) {
    await disconnectDB();
  }
}

if (process.argv[1]?.includes('seedData.js')) {
  runSeed({ closeConnection: true }).catch((err) => {
    console.error('[Seed] Failed:', err);
    process.exit(1);
  });
}
