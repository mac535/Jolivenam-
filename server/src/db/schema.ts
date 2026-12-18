import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

// ─── Jobs ───────────────────────────────────────────────────────────────────────
export const jobs = sqliteTable('jobs', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  company: text('company').notNull(),
  companyNormalized: text('company_normalized').notNull(),

  // Location
  location: text('location'),
  locationNormalized: text('location_normalized'),
  country: text('country'),
  state: text('state'),
  city: text('city'),
  workArrangement: text('work_arrangement'), // remote | hybrid | onsite | unknown

  // Employment
  employmentType: text('employment_type'), // fulltime | parttime | internship | contract | apprenticeship | graduate_trainee
  isInternship: integer('is_internship', { mode: 'boolean' }).default(false),
  isGovernment: integer('is_government', { mode: 'boolean' }).default(false),

  // Compensation
  salaryMin: real('salary_min'),
  salaryMax: real('salary_max'),
  salaryCurrency: text('salary_currency'),
  salaryPeriod: text('salary_period'), // hourly | monthly | yearly
  stipend: text('stipend'), // For internships, raw text
  compensationDisclosed: integer('compensation_disclosed', { mode: 'boolean' }).default(false),

  // Description
  description: text('description'),
  responsibilities: text('responsibilities'),
  requiredQualifications: text('required_qualifications'),
  preferredQualifications: text('preferred_qualifications'),
  descriptionHash: text('description_hash'),

  // Requirements
  experienceRequired: text('experience_required'),
  experienceYearsMin: integer('experience_years_min'),
  experienceYearsMax: integer('experience_years_max'),
  educationRequired: text('education_required'),
  graduationYear: text('graduation_year'),
  fresherEligible: integer('fresher_eligible', { mode: 'boolean' }),

  // Application
  applicationUrl: text('application_url'),
  applicationUrlType: text('application_url_type'), // official | ats | third_party | unknown
  applicationUrlVerified: integer('application_url_verified', { mode: 'boolean' }).default(false),
  applicationUrlBroken: integer('application_url_broken', { mode: 'boolean' }).default(false),

  // Dates
  postedDate: text('posted_date'),
  applicationDeadline: text('application_deadline'),
  discoveredAt: text('discovered_at').notNull(),
  lastVerifiedAt: text('last_verified_at'),

  // Government-specific
  governmentOrg: text('government_org'),
  notificationNumber: text('notification_number'),
  applicationFee: text('application_fee'),
  examProcess: text('exam_process'),
  ageCriteria: text('age_criteria'),
  officialNotificationUrl: text('official_notification_url'),

  // Status
  jobStatus: text('job_status').default('active'), // active | expired | unknown
  
  // Metadata
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// ─── Job Sources (many sources per job due to dedup merging) ────────────────
export const jobSources = sqliteTable('job_sources', {
  id: text('id').primaryKey(),
  jobId: text('job_id').notNull().references(() => jobs.id),
  sourceType: text('source_type').notNull(), // jobdexo | linkedin | google | company_career | government | rss | manual
  sourceName: text('source_name'),
  sourceUrl: text('source_url'),
  originalTitle: text('original_title'),
  discoveredAt: text('discovered_at').notNull(),
});

// ─── Discovery Sources (configured connectors) ─────────────────────────────
export const sources = sqliteTable('sources', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull(), // jobdexo | linkedin | google | company_career | government | rss
  enabled: integer('enabled', { mode: 'boolean' }).default(true),
  config: text('config'), // JSON string for source-specific config
  lastScanAt: text('last_scan_at'),
  lastScanStatus: text('last_scan_status'), // success | error | partial
  lastError: text('last_error'),
  createdAt: text('created_at').notNull(),
});

// ─── Scan History ───────────────────────────────────────────────────────────
export const scans = sqliteTable('scans', {
  id: text('id').primaryKey(),
  sourceId: text('source_id').references(() => sources.id),
  sourceName: text('source_name'),
  status: text('status').notNull(), // running | completed | failed | partial
  startedAt: text('started_at').notNull(),
  completedAt: text('completed_at'),
  jobsFound: integer('jobs_found').default(0),
  jobsNew: integer('jobs_new').default(0),
  jobsUpdated: integer('jobs_updated').default(0),
  duplicatesRemoved: integer('duplicates_removed').default(0),
  errors: text('errors'), // JSON array of error strings
  logPath: text('log_path'),
});

// ─── Resumes ────────────────────────────────────────────────────────────────
export const resumes = sqliteTable('resumes', {
  id: text('id').primaryKey(),
  filename: text('filename').notNull(),
  originalPath: text('original_path').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSize: integer('file_size').notNull(),
  extractedText: text('extracted_text'),
  version: integer('version').notNull().default(1),
  isActive: integer('is_active', { mode: 'boolean' }).default(true),
  createdAt: text('created_at').notNull(),
});

// ─── Candidate Profile ─────────────────────────────────────────────────────
export const candidateProfiles = sqliteTable('candidate_profiles', {
  id: text('id').primaryKey(),
  resumeId: text('resume_id').references(() => resumes.id),
  name: text('name'),
  email: text('email'),
  phone: text('phone'),
  location: text('location'),
  summary: text('summary'),
  skills: text('skills'), // JSON array
  education: text('education'), // JSON array
  experience: text('experience'), // JSON array
  projects: text('projects'), // JSON array
  certifications: text('certifications'), // JSON array
  languages: text('languages'), // JSON array
  interests: text('interests'), // JSON array
  lastEditedAt: text('last_edited_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// ─── AI Match Results ───────────────────────────────────────────────────────
export const matchResults = sqliteTable('match_results', {
  id: text('id').primaryKey(),
  jobId: text('job_id').notNull().references(() => jobs.id),
  resumeId: text('resume_id').notNull().references(() => resumes.id),
  resumeVersion: integer('resume_version').notNull(),
  descriptionHash: text('description_hash').notNull(),

  // Scores (0-100)
  overallScore: integer('overall_score').notNull(),
  requiredSkillScore: integer('required_skill_score'),
  preferredSkillScore: integer('preferred_skill_score'),
  experienceScore: integer('experience_score'),
  educationScore: integer('education_score'),
  projectRelevanceScore: integer('project_relevance_score'),

  // Analysis
  missingMandatory: text('missing_mandatory'), // JSON
  niceToHaveGaps: text('nice_to_have_gaps'), // JSON
  dealBreakers: text('deal_breakers'), // JSON
  evidence: text('evidence'), // JSON
  verdict: text('verdict'), // strong_match | good_match | partial_match | weak_match | ineligible
  explanation: text('explanation'),
  suggestedPrep: text('suggested_prep'), // JSON
  fullAnalysis: text('full_analysis'), // Complete JSON from Claude

  // Meta
  modelUsed: text('model_used'),
  tokensUsed: integer('tokens_used'),
  evaluatedAt: text('evaluated_at').notNull(),
});

// ─── Application Tracking ───────────────────────────────────────────────────
export const applications = sqliteTable('applications', {
  id: text('id').primaryKey(),
  jobId: text('job_id').notNull().references(() => jobs.id),
  status: text('status').notNull().default('not_applied'),
  // not_applied | interested | preparing | applied | assessment | interview | offer | rejected | withdrawn | expired
  applicationDate: text('application_date'),
  applicationUrlUsed: text('application_url_used'),
  resumeVersionUsed: integer('resume_version_used'),
  notes: text('notes'),
  confirmationNumber: text('confirmation_number'),
  nextFollowUp: text('next_follow_up'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// ─── Application Status History ─────────────────────────────────────────────
export const applicationHistory = sqliteTable('application_history', {
  id: text('id').primaryKey(),
  applicationId: text('application_id').notNull().references(() => applications.id),
  fromStatus: text('from_status'),
  toStatus: text('to_status').notNull(),
  notes: text('notes'),
  changedAt: text('changed_at').notNull(),
});

// ─── Settings ───────────────────────────────────────────────────────────────
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// ─── API Usage Tracking ─────────────────────────────────────────────────────
export const apiUsage = sqliteTable('api_usage', {
  id: text('id').primaryKey(),
  provider: text('provider').notNull(), // anthropic | google
  model: text('model'),
  tokensIn: integer('tokens_in').default(0),
  tokensOut: integer('tokens_out').default(0),
  estimatedCost: real('estimated_cost'),
  operation: text('operation'), // match | search | verify
  createdAt: text('created_at').notNull(),
});
