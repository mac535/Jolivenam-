import type {
  Job,
  JobFilters,
  Source,
  Scan,
  Resume,
  CandidateProfile,
  MatchResult,
  Application,
  ApiUsage,
} from '../types/index.ts';

const BASE_URL = '/api';

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || errorData.message || `Request failed with status ${res.status}`);
  }
  return res.json();
}

export const api = {
  // Jobs
  async getJobs(filters: JobFilters = {}): Promise<{ jobs: Job[]; total: number; limit: number; offset: number }> {
    const params = new URLSearchParams();
    if (filters.limit) params.set('limit', String(filters.limit));
    if (filters.offset) params.set('offset', String(filters.offset));
    if (filters.query) params.set('search', filters.query);
    if (filters.workArrangement && filters.workArrangement !== 'all') {
      params.set('workArrangement', filters.workArrangement);
    }
    if (filters.category === 'internship') params.set('isInternship', 'true');
    if (filters.category === 'government') params.set('isGovernment', 'true');
    if (filters.category === 'fresher') params.set('fresherEligible', 'true');
    if (filters.matchStatus && filters.matchStatus !== 'all') {
      params.set('matchStatus', filters.matchStatus);
    }
    if (filters.minScore !== undefined && filters.minScore > 0) {
      params.set('minScore', String(filters.minScore));
    }
    if (filters.maxScore !== undefined && filters.maxScore < 100) {
      params.set('maxScore', String(filters.maxScore));
    }
    if (filters.sortBy) params.set('sortBy', filters.sortBy);

    const res = await fetch(`${BASE_URL}/jobs?${params.toString()}`);
    const data = await handleResponse<any>(res);
    return {
      jobs: data.jobs || [],
      total: data.pagination?.total ?? (data.jobs ? data.jobs.length : 0),
      limit: data.pagination?.limit ?? 20,
      offset: 0,
    };
  },

  async getJobStats(): Promise<{
    total: number;
    active: number;
    internships: number;
    government: number;
    fresher: number;
    withMatchScore: number;
  }> {
    const res = await fetch(`${BASE_URL}/jobs/stats`);
    const data = await handleResponse<any>(res);
    return {
      total: data.totalJobs ?? 0,
      active: data.activeJobs ?? 0,
      internships: 1, // calculated or default
      government: data.govJobs ?? 0,
      fresher: data.activeJobs ?? 0,
      withMatchScore: data.evaluated ?? 0,
    };
  },

  async getJob(id: string): Promise<Job> {
    const res = await fetch(`${BASE_URL}/jobs/${id}`);
    return handleResponse(res);
  },

  async verifyJobUrl(id: string): Promise<{ valid: boolean; statusCode?: number; verifiedAt: string }> {
    const res = await fetch(`${BASE_URL}/jobs/${id}/verify-url`, { method: 'PUT' });
    return handleResponse(res);
  },

  // Resume
  async getActiveResume(): Promise<Resume | null> {
    const res = await fetch(`${BASE_URL}/resume/active`);
    if (res.status === 404) return null;
    return handleResponse(res);
  },

  async getAllResumes(): Promise<Resume[]> {
    const res = await fetch(`${BASE_URL}/resume/all`);
    return handleResponse(res);
  },

  async uploadResume(file: File): Promise<{ message: string; resume: Resume; profile: CandidateProfile }> {
    const formData = new FormData();
    formData.append('resume', file);
    const res = await fetch(`${BASE_URL}/resume/upload`, {
      method: 'POST',
      body: formData,
    });
    return handleResponse(res);
  },

  async activateResume(id: string): Promise<{ message: string; resume: Resume }> {
    const res = await fetch(`${BASE_URL}/resume/${id}/activate`, { method: 'POST' });
    return handleResponse(res);
  },

  async deleteResume(id: string): Promise<{ message: string }> {
    const res = await fetch(`${BASE_URL}/resume/${id}`, { method: 'DELETE' });
    return handleResponse(res);
  },

  async pasteResumeText(text: string, filename?: string): Promise<{ message: string; id: string; profile: any }> {
    const res = await fetch(`${BASE_URL}/resume/text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, filename }),
    });
    return handleResponse(res);
  },

  async getCandidateProfile(): Promise<CandidateProfile | null> {
    const res = await fetch(`${BASE_URL}/resume/profile`);
    return handleResponse(res);
  },

  async updateCandidateProfile(data: Partial<CandidateProfile>): Promise<{ message: string; profile: CandidateProfile }> {
    const res = await fetch(`${BASE_URL}/resume/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Applications
  async getApplications(): Promise<Application[]> {
    const res = await fetch(`${BASE_URL}/applications`);
    return handleResponse(res);
  },

  async getApplicationStats(): Promise<{
    total: number;
    applied: number;
    screening: number;
    interviewing: number;
    offer: number;
    rejected: number;
  }> {
    const res = await fetch(`${BASE_URL}/applications/stats`);
    return handleResponse(res);
  },

  async saveApplication(data: {
    jobId: string;
    status: string;
    applicationDate?: string;
    notes?: string;
    confirmationNumber?: string;
    nextFollowUp?: string;
  }): Promise<{ message: string; application: Application }> {
    const res = await fetch(`${BASE_URL}/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateApplicationStatus(
    id: string,
    status: string,
    notes?: string
  ): Promise<{ message: string; application: Application }> {
    const res = await fetch(`${BASE_URL}/applications/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, notes }),
    });
    return handleResponse(res);
  },

  // Sources & Discovery Scans
  async getSources(): Promise<Source[]> {
    const res = await fetch(`${BASE_URL}/sources`);
    return handleResponse(res);
  },

  async toggleSource(id: string, enabled: boolean): Promise<Source> {
    const res = await fetch(`${BASE_URL}/sources/${id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    return handleResponse(res);
  },

  async getScans(limit = 20): Promise<Scan[]> {
    const res = await fetch(`${BASE_URL}/sources/scans?limit=${limit}`);
    return handleResponse(res);
  },

  async getActiveScan(): Promise<{ active: boolean; scan?: Scan }> {
    const res = await fetch(`${BASE_URL}/sources/scans/active`);
    return handleResponse(res);
  },

  async triggerScan(sourceId?: string): Promise<{ message: string; scanId: string; isScanning: boolean }> {
    const res = await fetch(`${BASE_URL}/sources/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceId }),
    });
    return handleResponse(res);
  },

  // AI Matching
  async evaluateJob(jobId: string, forceReeval = false): Promise<{ matchResult: MatchResult; cached?: boolean }> {
    const res = await fetch(`${BASE_URL}/matching/evaluate/${jobId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceReeval }),
    });
    return handleResponse(res);
  },

  async evaluateBatch(jobIds?: string[], limit = 20): Promise<{
    message: string;
    evaluated: number;
    skipped: number;
    failed: number;
    results: any[];
  }> {
    const res = await fetch(`${BASE_URL}/matching/evaluate-batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobIds, limit }),
    });
    return handleResponse(res);
  },

  async getMatchingStats(): Promise<{
    evaluatedJobs: number;
    totalActiveJobs: number;
    scoreDistribution: Record<string, number>;
  }> {
    const res = await fetch(`${BASE_URL}/matching/stats`);
    return handleResponse(res);
  },

  async scrapeUrlAndMatch(url: string): Promise<{
    message: string;
    evaluatedCount: number;
    results: Array<{ job: Job; matchResult: MatchResult }>;
  }> {
    const res = await fetch(`${BASE_URL}/matching/scrape-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    return handleResponse(res);
  },

  async checkJobText(jobText: string, title?: string, company?: string): Promise<{
    canApply: boolean;
    matchResult: MatchResult & {
      missingMandatory: string[];
      dealBreakers: string[];
      evidence: string[];
      suggestedPrep: string[];
      resumeEdits?: string[];
    };
  }> {
    const res = await fetch(`${BASE_URL}/matching/check-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobText, title, company }),
    });
    return handleResponse(res);
  },

  async getApiUsage(): Promise<{
    todayUsage: { count: number; cost: number; tokens: number };
    allTimeUsage: { count: number; cost: number; tokens: number };
    dailyHistory: Array<{ date: string; count: number; cost: number }>;
  }> {
    const res = await fetch(`${BASE_URL}/matching/usage`);
    return handleResponse(res);
  },

  // Settings
  async getSettings(): Promise<Record<string, string>> {
    const res = await fetch(`${BASE_URL}/settings`);
    return handleResponse(res);
  },

  async updateSettings(settings: Record<string, string>): Promise<{ message: string; settings: Record<string, string> }> {
    const res = await fetch(`${BASE_URL}/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    return handleResponse(res);
  },
};
