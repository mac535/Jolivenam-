import { Router, Request, Response } from 'express';
import { db } from '../db/index.js';
import { matchResults, resumes, jobs, apiUsage, settings } from '../db/schema.js';
import { eq, desc, sql, gte } from 'drizzle-orm';
import { asyncHandler } from '../middleware/error.js';
import { evaluateJobMatch, evaluateLocally, evaluateWithOpenRouter, evaluateWithClaude, getActiveRubric, saveMatchResult, type MatchResult } from '../services/matching/claude.js';
import { scrapeJobsFromUrl } from '../services/discovery/url-scraper.js';
import { discoveryManager } from '../services/discovery/manager.js';
import { config } from '../utils/config.js';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger.js';

const router = Router();

// POST /api/matching/evaluate/:jobId — Evaluate a single job
router.post('/evaluate/:jobId', asyncHandler(async (req: Request, res: Response) => {
  const job = db.select().from(jobs).where(eq(jobs.id, String(req.params.jobId))).get();
  if (!job) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  const resume = db.select().from(resumes).where(eq(resumes.isActive, true)).limit(1).get();
  if (!resume) {
    res.status(400).json({ error: 'No active resume. Please upload a resume first.' });
    return;
  }

  if (!job.description) {
    res.status(400).json({ error: 'Job has no description to evaluate against.' });
    return;
  }

  // Check for cached result
  const cached = db.select().from(matchResults)
    .where(
      sql`${matchResults.jobId} = ${job.id} AND ${matchResults.resumeVersion} = ${resume.version} AND ${matchResults.descriptionHash} = ${job.descriptionHash}`
    )
    .get();

  if (cached && !req.body.forceReeval) {
    res.json({ matchResult: cached, cached: true });
    return;
  }

  // Check daily limit across AI providers
  const today = new Date().toISOString().split('T')[0];
  const dailyCount = db.select({ count: sql<number>`COUNT(*)` })
    .from(apiUsage)
    .where(sql`${apiUsage.provider} IN ('openrouter', 'anthropic') AND ${apiUsage.createdAt} >= ${today}`)
    .get()?.count ?? 0;

  const dailyLimit = db.select().from(settings).where(eq(settings.key, 'daily_ai_evaluation_limit')).get();
  const limit = parseInt(dailyLimit?.value || '200', 10);

  if (dailyCount >= limit) {
    res.status(429).json({
      error: 'Daily AI evaluation limit reached',
      used: dailyCount,
      limit,
      message: `You've used ${dailyCount}/${limit} evaluations today. Increase the limit in Settings or try again tomorrow.`,
    });
    return;
  }

  // Get scoring rubric
  const rubric = getActiveRubric();

  try {
    const result = await evaluateJobMatch(job, resume, rubric);
    const matchId = saveMatchResult(job, resume, result);

    res.json({ matchResult: { id: matchId, ...result }, cached: false });
  } catch (err: any) {
    logger.error('AI evaluation failed', err);
    res.status(500).json({
      error: 'AI evaluation failed',
      message: err.message,
      suggestion: 'Check your OPENROUTER_API_KEY or ANTHROPIC_API_KEY in the .env file.',
    });
  }
}));

// POST /api/matching/batch or /api/matching/evaluate-batch — Evaluate multiple jobs
router.post(['/batch', '/evaluate-batch'], asyncHandler(async (req: Request, res: Response) => {
  let { jobIds, maxEvaluations = 30, limit } = req.body;
  const max = limit || maxEvaluations || 30;

  const resume = db.select().from(resumes).where(eq(resumes.isActive, true)).limit(1).get();
  if (!resume) {
    res.status(400).json({ error: 'No active resume. Please upload a resume first.' });
    return;
  }

  const rubricSetting = db.select().from(settings).where(eq(settings.key, 'scoring_rubric')).get();
  const rubric = rubricSetting ? JSON.parse(rubricSetting.value) : {
    required_technical_skills: 30,
    project_experience: 20,
    education_eligibility: 20,
    role_experience: 20,
    preferred_skills: 10,
  };

  const autoSelect = !jobIds || !Array.isArray(jobIds) || jobIds.length === 0;
  let candidateJobs: any[] = [];
  let preFiltered = 0;

  if (autoSelect) {
    const unscoredJobs = db.select()
      .from(jobs)
      .where(sql`NOT EXISTS (SELECT 1 FROM match_results WHERE match_results.job_id = ${jobs.id} AND match_results.resume_version = ${resume.version}) AND ${jobs.description} IS NOT NULL`)
      .orderBy(desc(jobs.discoveredAt))
      .limit(Math.max(max * 4, 100))
      .all();

    const promising: Array<{ job: any; localScore: number }> = [];
    for (const job of unscoredJobs) {
      const local = evaluateLocally(job, resume, rubric);
      if (local.dealBreakers.length > 0 || local.overallScore < 35) {
        saveMatchResult(job, resume, local);
        preFiltered++;
      } else {
        promising.push({ job, localScore: local.overallScore });
      }
    }

    promising.sort((a, b) => b.localScore - a.localScore);
    candidateJobs = promising.slice(0, max).map(p => p.job);
  } else {
    for (const id of jobIds.slice(0, max)) {
      const job = db.select().from(jobs).where(eq(jobs.id, id)).get();
      if (job) candidateJobs.push(job);
    }
  }

  if (candidateJobs.length === 0 && preFiltered === 0) {
    res.json({
      message: 'All available jobs are already matched against your active resume!',
      evaluated: 0,
      preFiltered: 0,
      skipped: 0,
      failed: 0,
      results: [],
    });
    return;
  }

  const results: any[] = [];
  let evaluated = 0;
  let skipped = 0;
  let failed = 0;

  let claudeVerified = 0;

  for (const job of candidateJobs) {
    if (!job || !job.description) {
      skipped++;
      continue;
    }

    try {
      let match: MatchResult;
      if (config.openrouterApiKey && config.anthropicApiKey) {
        // Tier 2: Fast screen with OpenRouter (e.g., Gemini Flash)
        const screened = await evaluateWithOpenRouter(job, resume, rubric);
        if (screened && screened.overallScore >= 65 && screened.dealBreakers.length === 0) {
          // Tier 3: Final callback-level verification with Claude Sonnet
          const verified = await evaluateWithClaude(job, resume, rubric);
          match = verified || screened;
          if (verified) claudeVerified++;
        } else {
          match = screened || (await evaluateWithClaude(job, resume, rubric)) || evaluateLocally(job, resume, rubric);
        }
      } else {
        match = await evaluateJobMatch(job, resume, rubric);
      }

      saveMatchResult(job, resume, match);
      evaluated++;
      results.push({ jobId: job.id, overallScore: match.overallScore, verdict: match.verdict });
    } catch (err) {
      logger.error(`Batch match failed for job ${job.id}`, err);
      failed++;
    }
  }

  res.json({
    message: `Evaluated ${evaluated} promising jobs (${claudeVerified} Claude-verified, ${preFiltered} obvious mismatches pre-filtered locally).`,
    evaluated,
    claudeVerified,
    preFiltered,
    skipped,
    failed,
    results,
  });
}));

// POST /api/matching/scrape-url — Scrape any career/job URL and match against active resume
router.post('/scrape-url', asyncHandler(async (req: Request, res: Response) => {
  const { url } = req.body;
  if (!url || typeof url !== 'string') {
    res.status(400).json({ error: 'Please provide a valid URL.' });
    return;
  }

  const resume = db.select().from(resumes).where(eq(resumes.isActive, true)).limit(1).get();
  if (!resume) {
    res.status(400).json({ error: 'No active resume. Please upload a resume first.' });
    return;
  }

  const scraped = await scrapeJobsFromUrl(url);
  const rubric = getActiveRubric();
  const matched: any[] = [];

  for (const item of scraped) {
    const { jobId } = discoveryManager.storeJob(item);
    if (!jobId) continue;
    const savedJob = db.select().from(jobs).where(eq(jobs.id, jobId)).get();
    if (!savedJob) continue;

    const match = await evaluateJobMatch(savedJob, resume, rubric);
    const matchId = saveMatchResult(savedJob, resume, match);
    matched.push({
      job: savedJob,
      matchResult: { id: matchId, ...match },
    });
  }

  matched.sort((a, b) => (b.matchResult?.overallScore ?? 0) - (a.matchResult?.overallScore ?? 0));

  res.json({
    message: `Scraped & matched ${matched.length} job(s) from URL.`,
    evaluatedCount: matched.length,
    results: matched,
  });
}));

// POST /api/matching/check-text — Paste raw JD text to check eligibility & resume skill edits
router.post('/check-text', asyncHandler(async (req: Request, res: Response) => {
  const { jobText, title, company } = req.body;
  if (!jobText || typeof jobText !== 'string' || jobText.trim().length < 30) {
    res.status(400).json({ error: 'Please paste a job description (at least 30 characters).' });
    return;
  }

  const resume = db.select().from(resumes).where(eq(resumes.isActive, true)).limit(1).get();
  if (!resume) {
    res.status(400).json({ error: 'No active resume. Please upload a resume first.' });
    return;
  }

  const rubric = getActiveRubric();
  const adHocJob = {
    title: title?.trim() || 'Pasted Job Role',
    company: company?.trim() || 'Target Company',
    description: jobText.trim().slice(0, 12000),
  };

  const result = await evaluateJobMatch(adHocJob, resume, rubric);
  const canApply = result.overallScore >= 60 && result.dealBreakers.length === 0;

  res.json({
    canApply,
    matchResult: result,
  });
}));

// GET /api/matching/:jobId — Get match result for a job
router.get('/:jobId', asyncHandler(async (req: Request, res: Response) => {
  const match = db.select().from(matchResults)
    .where(eq(matchResults.jobId, String(req.params.jobId)))
    .orderBy(desc(matchResults.evaluatedAt))
    .limit(1)
    .get();

  if (!match) {
    res.json({ matchResult: null });
    return;
  }

  res.json({
    matchResult: {
      ...match,
      missingMandatory: JSON.parse(match.missingMandatory || '[]'),
      niceToHaveGaps: JSON.parse(match.niceToHaveGaps || '[]'),
      dealBreakers: JSON.parse(match.dealBreakers || '[]'),
      evidence: JSON.parse(match.evidence || '[]'),
      suggestedPrep: JSON.parse(match.suggestedPrep || '[]'),
      fullAnalysis: JSON.parse(match.fullAnalysis || '{}'),
    },
  });
}));

export default router;
