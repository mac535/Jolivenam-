export interface Job {
  id: string;
  title: string;
  company: string;
  companyNormalized: string;
  location: string | null;
  locationNormalized: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  workArrangement: 'remote' | 'hybrid' | 'onsite' | null;
  employmentType: 'full-time' | 'part-time' | 'internship' | 'contract' | null;
  isInternship: boolean;
  isGovernment: boolean;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  stipend: string | null;
  compensationDisclosed: boolean;
  description: string | null;
  responsibilities: string | null;
  requiredQualifications: string | null;
  preferredQualifications: string | null;
  descriptionHash: string | null;
  experienceRequired: string | null;
  experienceYearsMin: number | null;
  experienceYearsMax: number | null;
  educationRequired: string | null;
  graduationYear: string | null;
  fresherEligible: boolean | null;
  applicationUrl: string | null;
  applicationUrlType: 'direct_ats' | 'company_careers' | 'aggregator' | 'official_gov' | null;
  applicationUrlVerified: boolean;
  applicationUrlBroken: boolean;
  postedDate: string | null;
  applicationDeadline: string | null;
  discoveredAt: string;
  lastVerifiedAt: string | null;
  governmentOrg: string | null;
  notificationNumber: string | null;
  applicationFee: string | null;
  examProcess: string | null;
  ageCriteria: string | null;
  officialNotificationUrl: string | null;
  jobStatus: 'active' | 'expired' | 'closed';
  createdAt: string;
  updatedAt: string;
  
  // Joined fields
  sources?: JobSource[];
  matchResult?: MatchResult | null;
  application?: Application | null;
}

export interface JobSource {
  id: string;
  jobId: string;
  sourceType: string;
  sourceName: string | null;
  sourceUrl: string | null;
  originalTitle: string | null;
  discoveredAt: string;
}

export interface Source {
  id: string;
  name: string;
  type: string;
  enabled: boolean;
  config: string;
  lastScanAt: string | null;
  lastScanStatus: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface Scan {
  id: string;
  sourceId: string | null;
  sourceName: string | null;
  status: 'pending' | 'running' | 'completed' | 'failed';
  startedAt: string;
  completedAt: string | null;
  jobsFound: number;
  jobsNew: number;
  jobsUpdated: number;
  duplicatesRemoved: number;
  errors: string | null;
  logPath: string | null;
}

export interface Resume {
  id: string;
  filename: string;
  originalPath: string;
  mimeType: string;
  fileSize: number;
  extractedText: string | null;
  version: number;
  isActive: boolean;
  createdAt: string;
}

export interface CandidateProfile {
  id: string;
  resumeId: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  summary: string | null;
  skills: string | null; // JSON string array
  education: string | null; // JSON string array
  experience: string | null; // JSON string array
  projects: string | null; // JSON string array
  certifications: string | null; // JSON string array
  languages: string | null; // JSON string array
  interests: string | null;
  lastEditedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MatchResult {
  id: string;
  jobId: string;
  resumeId: string;
  resumeVersion: number;
  descriptionHash: string;
  overallScore: number;
  requiredSkillScore: number | null;
  preferredSkillScore: number | null;
  experienceScore: number | null;
  educationScore: number | null;
  projectRelevanceScore: number | null;
  missingMandatory: string | null; // JSON string array
  niceToHaveGaps: string | null; // JSON string array
  dealBreakers: string | null; // JSON string array
  evidence: string | null; // JSON string array
  verdict: 'strong_match' | 'good_match' | 'partial_match' | 'weak_match' | 'ineligible' | null;
  explanation: string | null;
  suggestedPrep: string | null; // JSON string array
  resumeEdits?: string[] | string | null;
  fullAnalysis: string | null;
  modelUsed: string | null;
  tokensUsed: number | null;
  evaluatedAt: string;
}

export interface Application {
  id: string;
  jobId: string;
  status: 'not_applied' | 'applied' | 'screening' | 'interviewing' | 'offer' | 'rejected' | 'archived';
  applicationDate: string | null;
  applicationUrlUsed: string | null;
  resumeVersionUsed: number | null;
  notes: string | null;
  confirmationNumber: string | null;
  nextFollowUp: string | null;
  createdAt: string;
  updatedAt: string;
  job?: Job;
  history?: ApplicationHistory[];
}

export interface ApplicationHistory {
  id: string;
  applicationId: string;
  fromStatus: string | null;
  toStatus: string;
  notes: string | null;
  changedAt: string;
}

export interface ApiUsage {
  id: string;
  provider: string;
  model: string | null;
  tokensIn: number;
  tokensOut: number;
  estimatedCost: number;
  operation: string;
  createdAt: string;
}

export interface ScoringRubric {
  required_technical_skills: number;
  project_experience: number;
  education_eligibility: number;
  role_experience: number;
  preferred_skills: number;
}

export interface JobFilters {
  query?: string;
  category?: 'all' | 'fresher' | 'internship' | 'government' | 'offcampus';
  workArrangement?: 'all' | 'remote' | 'hybrid' | 'onsite';
  minScore?: number;
  maxScore?: number;
  deadlineStatus?: 'all' | 'active_only' | 'expiring_soon';
  hasMatchScore?: boolean;
  matchStatus?: 'all' | 'matched' | 'unmatched';
  sortBy?: 'discoveredAt' | 'score_desc' | 'posted_desc' | 'deadline_asc' | 'title_asc';
  limit?: number;
  offset?: number;
}
