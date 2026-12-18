import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/index.js';
import { applications, applicationHistory, jobs } from '../db/schema.js';
import { eq, desc, sql, and, gte, lte } from 'drizzle-orm';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

const VALID_STATUSES = [
  'not_applied', 'interested', 'preparing', 'applied',
  'assessment', 'interview', 'offer', 'rejected', 'withdrawn', 'expired'
];

// GET /api/applications — List all applications
router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const { status, sortBy = 'updatedAt', sortOrder = 'desc' } = req.query;

  let query = db.select({
    application: applications,
    jobTitle: jobs.title,
    jobCompany: jobs.company,
    jobLocation: jobs.location,
    jobEmploymentType: jobs.employmentType,
    jobApplicationUrl: jobs.applicationUrl,
    jobDeadline: jobs.applicationDeadline,
  })
    .from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id));

  const allApps = query.orderBy(
    sortOrder === 'asc' ? sql`${applications.updatedAt} ASC` : sql`${applications.updatedAt} DESC`
  ).all();

  let filtered = allApps;
  if (status) {
    const statuses = (status as string).split(',');
    filtered = allApps.filter(a => statuses.includes(a.application.status));
  }

  res.json(filtered.map(row => ({
    ...row.application,
    job: {
      title: row.jobTitle,
      company: row.jobCompany,
      location: row.jobLocation,
      employmentType: row.jobEmploymentType,
      applicationUrl: row.jobApplicationUrl,
      deadline: row.jobDeadline,
    },
  })));
}));

// GET /api/applications/stats — Application tracker summary
router.get('/stats', asyncHandler(async (_req: Request, res: Response) => {
  const stats = db.select({
    status: applications.status,
    count: sql<number>`COUNT(*)`,
  }).from(applications).groupBy(applications.status).all();

  const counts: Record<string, number> = {};
  VALID_STATUSES.forEach(s => { counts[s] = 0; });
  stats.forEach(s => { counts[s.status] = s.count; });

  // Upcoming follow-ups
  const now = new Date().toISOString();
  const weekFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const upcomingFollowUps = db.select({ count: sql<number>`COUNT(*)` })
    .from(applications)
    .where(and(
      gte(applications.nextFollowUp, now),
      lte(applications.nextFollowUp, weekFromNow)
    ))
    .get()?.count ?? 0;

  res.json({ ...counts, upcomingFollowUps, total: stats.reduce((acc, s) => acc + s.count, 0) });
}));

// POST /api/applications — Create or update application status
router.post('/', asyncHandler(async (req: Request, res: Response) => {
  const { jobId, status, applicationDate, applicationUrlUsed, resumeVersionUsed, notes, confirmationNumber, nextFollowUp } = req.body;

  if (!jobId) {
    res.status(400).json({ error: 'jobId is required' });
    return;
  }

  if (status && !VALID_STATUSES.includes(status)) {
    res.status(400).json({ error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` });
    return;
  }

  // Check job exists
  const job = db.select().from(jobs).where(eq(jobs.id, jobId)).get();
  if (!job) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  const now = new Date().toISOString();
  const newStatus = status || 'applied';

  // Check for existing application
  let existing = db.select().from(applications).where(eq(applications.jobId, jobId)).get();

  if (existing) {
    const oldStatus = existing.status;

    db.update(applications).set({
      status: newStatus,
      applicationDate: applicationDate || existing.applicationDate,
      applicationUrlUsed: applicationUrlUsed || existing.applicationUrlUsed,
      resumeVersionUsed: resumeVersionUsed || existing.resumeVersionUsed,
      notes: notes !== undefined ? notes : existing.notes,
      confirmationNumber: confirmationNumber || existing.confirmationNumber,
      nextFollowUp: nextFollowUp !== undefined ? nextFollowUp : existing.nextFollowUp,
      updatedAt: now,
    }).where(eq(applications.id, existing.id)).run();

    // Record status change if status actually changed
    if (oldStatus !== newStatus) {
      db.insert(applicationHistory).values({
        id: uuidv4(),
        applicationId: existing.id,
        fromStatus: oldStatus,
        toStatus: newStatus,
        notes: notes || null,
        changedAt: now,
      }).run();
    }

    res.json({ id: existing.id, status: newStatus, updated: true });
  } else {
    const appId = uuidv4();

    db.insert(applications).values({
      id: appId,
      jobId,
      status: newStatus,
      applicationDate: applicationDate || (newStatus === 'applied' ? now : null),
      applicationUrlUsed,
      resumeVersionUsed,
      notes,
      confirmationNumber,
      nextFollowUp,
      createdAt: now,
      updatedAt: now,
    }).run();

    // Record initial status
    db.insert(applicationHistory).values({
      id: uuidv4(),
      applicationId: appId,
      fromStatus: null,
      toStatus: newStatus,
      notes: notes || null,
      changedAt: now,
    }).run();

    res.json({ id: appId, status: newStatus, created: true });
  }
}));

// GET /api/applications/:jobId/history — Get status history for a job's application
router.get('/:jobId/history', asyncHandler(async (req: Request, res: Response) => {
  const app = db.select().from(applications).where(eq(applications.jobId, String(req.params.jobId))).get();

  if (!app) {
    res.json([]);
    return;
  }

  const history = db.select()
    .from(applicationHistory)
    .where(eq(applicationHistory.applicationId, app.id))
    .orderBy(desc(applicationHistory.changedAt))
    .all();

  res.json(history);
}));

// DELETE /api/applications/:jobId — Remove application tracking
router.delete('/:jobId', asyncHandler(async (req: Request, res: Response) => {
  const app = db.select().from(applications).where(eq(applications.jobId, String(req.params.jobId))).get();

  if (!app) {
    res.status(404).json({ error: 'Application not found' });
    return;
  }

  db.delete(applicationHistory).where(eq(applicationHistory.applicationId, app.id)).run();
  db.delete(applications).where(eq(applications.id, app.id)).run();

  res.json({ success: true });
}));

export default router;
