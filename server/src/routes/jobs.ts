import { Router, Request, Response } from 'express';
import { db } from '../db/index.js';
import { jobs, jobSources, matchResults, applications } from '../db/schema.js';
import { eq, and, gte, lte, like, or, sql, desc, asc, inArray } from 'drizzle-orm';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

// GET /api/jobs — List jobs with filters, sorting, and pagination
router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const {
    page = '1',
    limit = '20',
    search,
    // Location filters
    country, state, city, workArrangement,
    // Employment filters
    employmentType, salaryMin, salaryMax, salaryCurrency, salaryPeriod,
    compensationDisclosed, isInternship,
    // Date filters
    postedAfter, postedBefore, deadlineAfter, deadlineBefore,
    // Score filters
    minScore, maxScore, matchStatus,
    // Other filters
    source, company, fresherEligible, isGovernment, jobStatus,
    applicationStatus, hasApplicationUrl, hasDeadline,
    // Sorting
    sortBy = 'discoveredAt', sortOrder = 'desc',
  } = req.query;

  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10)));
  const offset = (pageNum - 1) * limitNum;

  // Build WHERE conditions
  const conditions: any[] = [];

  if (search) {
    const searchTerm = `%${search}%`;
    conditions.push(
      or(
        like(jobs.title, searchTerm),
        like(jobs.company, searchTerm),
        like(jobs.description, searchTerm),
        like(jobs.location, searchTerm)
      )
    );
  }

  // Location filters
  if (country) conditions.push(eq(jobs.country, country as string));
  if (state) conditions.push(eq(jobs.state, state as string));
  if (city) conditions.push(eq(jobs.city, city as string));
  if (workArrangement) {
    const arrangements = (workArrangement as string).split(',');
    conditions.push(inArray(jobs.workArrangement, arrangements));
  }

  // Employment filters
  if (employmentType) {
    const types = (employmentType as string).split(',');
    conditions.push(inArray(jobs.employmentType, types));
  }
  if (salaryMin) conditions.push(gte(jobs.salaryMin, parseFloat(salaryMin as string)));
  if (salaryMax) conditions.push(lte(jobs.salaryMax, parseFloat(salaryMax as string)));
  if (compensationDisclosed === 'true') conditions.push(eq(jobs.compensationDisclosed, true));
  if (isInternship === 'true') conditions.push(eq(jobs.isInternship, true));

  // Date filters
  if (postedAfter) conditions.push(gte(jobs.postedDate, postedAfter as string));
  if (postedBefore) conditions.push(lte(jobs.postedDate, postedBefore as string));
  if (deadlineAfter) conditions.push(gte(jobs.applicationDeadline, deadlineAfter as string));
  if (deadlineBefore) conditions.push(lte(jobs.applicationDeadline, deadlineBefore as string));

  // Other filters
  if (fresherEligible === 'true') conditions.push(eq(jobs.fresherEligible, true));
  if (isGovernment === 'true') conditions.push(eq(jobs.isGovernment, true));
  if (jobStatus) conditions.push(eq(jobs.jobStatus, jobStatus as string));
  if (hasApplicationUrl === 'true') conditions.push(sql`${jobs.applicationUrl} IS NOT NULL AND ${jobs.applicationUrl} != ''`);
  if (hasDeadline === 'true') conditions.push(sql`${jobs.applicationDeadline} IS NOT NULL AND ${jobs.applicationDeadline} != ''`);
  if (company) conditions.push(like(jobs.companyNormalized, `%${(company as string).toLowerCase()}%`));

  // Match Status / Score filters
  if (matchStatus === 'unmatched') {
    conditions.push(sql`NOT EXISTS (SELECT 1 FROM match_results WHERE match_results.job_id = ${jobs.id})`);
  } else if (matchStatus === 'matched') {
    if (minScore !== undefined || maxScore !== undefined) {
      const min = minScore ? parseInt(minScore as string, 10) : 0;
      const max = maxScore ? parseInt(maxScore as string, 10) : 100;
      conditions.push(sql`EXISTS (SELECT 1 FROM match_results WHERE match_results.job_id = ${jobs.id} AND match_results.overall_score >= ${min} AND match_results.overall_score <= ${max})`);
    } else {
      conditions.push(sql`EXISTS (SELECT 1 FROM match_results WHERE match_results.job_id = ${jobs.id})`);
    }
  } else if (minScore !== undefined || (maxScore !== undefined && parseInt(maxScore as string, 10) < 100)) {
    const min = minScore ? parseInt(minScore as string, 10) : 0;
    const max = maxScore ? parseInt(maxScore as string, 10) : 100;
    if (min > 0 || max < 100) {
      conditions.push(sql`EXISTS (SELECT 1 FROM match_results WHERE match_results.job_id = ${jobs.id} AND match_results.overall_score >= ${min} AND match_results.overall_score <= ${max})`);
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  // Get total count
  const countResult = db.select({ count: sql<number>`COUNT(*)` })
    .from(jobs)
    .where(whereClause)
    .get();
  const total = countResult?.count ?? 0;

  // Sorting
  let orderClause;
  const dir = sortOrder === 'asc' ? asc : desc;
  switch (sortBy) {
    case 'score_desc':
      orderClause = sql`(SELECT overall_score FROM match_results WHERE match_results.job_id = ${jobs.id} ORDER BY evaluated_at DESC LIMIT 1) DESC NULLS LAST`;
      break;
    case 'score_asc':
      orderClause = sql`(SELECT overall_score FROM match_results WHERE match_results.job_id = ${jobs.id} ORDER BY evaluated_at DESC LIMIT 1) ASC NULLS LAST`;
      break;
    case 'title':
    case 'title_asc': orderClause = asc(jobs.title); break;
    case 'company': orderClause = dir(jobs.company); break;
    case 'postedDate':
    case 'posted_desc': orderClause = desc(jobs.postedDate); break;
    case 'deadline':
    case 'deadline_asc': orderClause = asc(jobs.applicationDeadline); break;
    case 'salary': orderClause = dir(jobs.salaryMax); break;
    default: orderClause = dir(jobs.discoveredAt);
  }

  // Fetch jobs
  const jobRows = db.select()
    .from(jobs)
    .where(whereClause)
    .orderBy(orderClause)
    .limit(limitNum)
    .offset(offset)
    .all();

  // Enrich with match scores, sources, and application status
  const enrichedJobs = jobRows.map(job => {
    const match = db.select()
      .from(matchResults)
      .where(eq(matchResults.jobId, job.id))
      .orderBy(desc(matchResults.evaluatedAt))
      .limit(1)
      .get();

    const sourcesForJob = db.select()
      .from(jobSources)
      .where(eq(jobSources.jobId, job.id))
      .all();

    const application = db.select()
      .from(applications)
      .where(eq(applications.jobId, job.id))
      .limit(1)
      .get();

    return {
      ...job,
      matchScore: match?.overallScore ?? null,
      matchVerdict: match?.verdict ?? null,
      matchResult: match ?? null,
      sources: sourcesForJob,
      applicationStatus: application?.status ?? 'not_applied',
      applicationId: application?.id ?? null,
      application: application ?? null,
    };
  });

  // Apply score filters after enrichment (since scores are in a different table)
  let filteredJobs = enrichedJobs;
  if (minScore || maxScore) {
    const min = minScore ? parseInt(minScore as string, 10) : 0;
    const max = maxScore ? parseInt(maxScore as string, 10) : 100;
    filteredJobs = enrichedJobs.filter(j =>
      j.matchScore !== null && j.matchScore >= min && j.matchScore <= max
    );
  }

  // Apply application status filter
  if (applicationStatus) {
    const statuses = (applicationStatus as string).split(',');
    filteredJobs = filteredJobs.filter(j => statuses.includes(j.applicationStatus));
  }

  // Sort by score if requested
  if (sortBy === 'matchScore') {
    filteredJobs.sort((a, b) => {
      const sa = a.matchScore ?? -1;
      const sb = b.matchScore ?? -1;
      return sortOrder === 'asc' ? sa - sb : sb - sa;
    });
  }

  res.json({
    jobs: filteredJobs,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum),
    },
  });
}));

// GET /api/jobs/stats — Dashboard statistics
router.get('/stats', asyncHandler(async (_req: Request, res: Response) => {
  const now = new Date().toISOString();
  const threeDaysFromNow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const totalJobs = db.select({ count: sql<number>`COUNT(*)` }).from(jobs).get()?.count ?? 0;
  const activeJobs = db.select({ count: sql<number>`COUNT(*)` }).from(jobs).where(eq(jobs.jobStatus, 'active')).get()?.count ?? 0;
  const newThisWeek = db.select({ count: sql<number>`COUNT(*)` }).from(jobs).where(gte(jobs.discoveredAt, sevenDaysAgo)).get()?.count ?? 0;

  const closingSoon = db.select({ count: sql<number>`COUNT(*)` }).from(jobs)
    .where(and(
      gte(jobs.applicationDeadline, now),
      lte(jobs.applicationDeadline, threeDaysFromNow)
    )).get()?.count ?? 0;

  // Application stats
  const appStats = db.select({
    status: applications.status,
    count: sql<number>`COUNT(*)`,
  }).from(applications).groupBy(applications.status).all();

  const applicationCounts: Record<string, number> = {};
  appStats.forEach(s => { applicationCounts[s.status] = s.count; });

  // Match score distribution
  const highMatch = db.select({ count: sql<number>`COUNT(*)` }).from(matchResults)
    .where(gte(matchResults.overallScore, 75)).get()?.count ?? 0;
  const evaluated = db.select({ count: sql<number>`COUNT(*)` }).from(matchResults).get()?.count ?? 0;

  // Government jobs
  const govJobs = db.select({ count: sql<number>`COUNT(*)` }).from(jobs).where(eq(jobs.isGovernment, true)).get()?.count ?? 0;

  res.json({
    totalJobs,
    activeJobs,
    newThisWeek,
    closingSoon,
    highMatch,
    evaluated,
    govJobs,
    applications: applicationCounts,
  });
}));

// GET /api/jobs/:id — Get single job with full details
router.get('/:id', asyncHandler(async (req: Request, res: Response) => {
  const job = db.select().from(jobs).where(eq(jobs.id, String(req.params.id))).get();

  if (!job) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  const match = db.select()
    .from(matchResults)
    .where(eq(matchResults.jobId, job.id))
    .orderBy(desc(matchResults.evaluatedAt))
    .limit(1)
    .get();

  const sourcesForJob = db.select()
    .from(jobSources)
    .where(eq(jobSources.jobId, job.id))
    .all();

  const application = db.select()
    .from(applications)
    .where(eq(applications.jobId, job.id))
    .limit(1)
    .get();

  res.json({
    ...job,
    matchResult: match ?? null,
    sources: sourcesForJob,
    application: application ?? null,
  });
}));

// DELETE /api/jobs/:id — Delete a job
router.delete('/:id', asyncHandler(async (req: Request, res: Response) => {
  const jobId = String(req.params.id);
  // Check for existing application
  const app = db.select().from(applications)
    .where(and(eq(applications.jobId, jobId), sql`${applications.status} != 'not_applied'`))
    .get();

  if (app) {
    res.status(400).json({ error: 'Cannot delete job with active application. Withdraw or remove application first.' });
    return;
  }

  db.delete(jobSources).where(eq(jobSources.jobId, jobId)).run();
  db.delete(matchResults).where(eq(matchResults.jobId, jobId)).run();
  db.delete(applications).where(eq(applications.jobId, jobId)).run();
  db.delete(jobs).where(eq(jobs.id, jobId)).run();

  res.json({ success: true });
}));

export default router;
