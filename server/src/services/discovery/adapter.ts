/**
 * Base interface for all job discovery source adapters.
 * Each source (Jobdexo, Google, LinkedIn, etc.) implements this interface.
 */

export interface DiscoveredJob {
  title: string;
  company: string;
  location?: string;
  country?: string;
  state?: string;
  city?: string;
  workArrangement?: 'remote' | 'hybrid' | 'onsite' | 'unknown';
  employmentType?: 'fulltime' | 'parttime' | 'internship' | 'contract' | 'apprenticeship' | 'graduate_trainee';
  isInternship?: boolean;
  isGovernment?: boolean;

  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  salaryPeriod?: 'hourly' | 'monthly' | 'yearly';
  stipend?: string;
  compensationDisclosed?: boolean;

  description?: string;
  responsibilities?: string;
  requiredQualifications?: string;
  preferredQualifications?: string;

  experienceRequired?: string;
  experienceYearsMin?: number;
  experienceYearsMax?: number;
  educationRequired?: string;
  graduationYear?: string;
  fresherEligible?: boolean;

  applicationUrl?: string;
  applicationUrlType?: 'official' | 'ats' | 'third_party' | 'unknown';

  postedDate?: string;
  applicationDeadline?: string;

  // Government-specific
  governmentOrg?: string;
  notificationNumber?: string;
  applicationFee?: string;
  examProcess?: string;
  ageCriteria?: string;
  officialNotificationUrl?: string;

  // Source tracking
  sourceType: string;
  sourceUrl?: string;
  sourceName?: string;
}

export interface ScanResult {
  jobs: DiscoveredJob[];
  errors: string[];
  totalFound: number;
}

export interface SourceAdapter {
  name: string;
  type: string;

  /** Check if this adapter is properly configured and can run */
  isConfigured(): boolean;

  /** Display what's missing or limited about this source */
  getLimitations(): string[];

  /** Discover jobs from this source */
  discover(searchConfig?: any): Promise<ScanResult>;
}
