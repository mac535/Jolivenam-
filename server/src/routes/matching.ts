import { Router, Request, Response } from 'express';
import { db } from '../db/index.js';
import { matchResults, resumes, jobs, apiUsage, settings } from '../db/schema.js';
import { eq, desc, sql, gte } from 'drizzle-orm';
import { asyncHandler } from '../middleware/error.js';
import { evaluateJobMatch } from '../services/matching/claude.js';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger.js';

const router = Router();

// POST /api/matching/evaluate/:jobId — Evaluate a single job
router.post('/evaluate/:jobId', asyncHandler(async (req: Request, res: Response) => {
  const job = db.select().from(jobs).where(eq(jobs.id, req.params.jobId)).get();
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

  // Check daily limit
  const today = new Date().toISOString().split('T')[0];
  const dailyCount = db.select({ count: sql<number>`COUNT(*)` })
    .from(apiUsage)
    .where(sql`${apiUsage.provider} = 'anthropic' AND ${apiUsage.createdAt} >= ${today}`)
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
  const rubricSetting = db.select().from(settings).where(eq(settings.key, 'scoring_rubric')).get();
  const rubric = rubricSetting ? JSON.parse(rubricSetting.value) : {
    required_technical_skills: 30,
    project_experience: 20,
    education_eligibility: 20,
    role_experience: 20,
    preferred_skills: 10,
  };

  try {
    const result = await evaluateJobMatch(job, resume, rubric);

    // Store result
    const matchId = uuidv4();
    const now = new Date().toISOString();

    db.insert(matchResults).values({
      id: matchId,
      jobId: job.id,
      resumeId: resume.id,
      resumeVersion: resume.version,
      descriptionHash: job.descriptionHash || '',
      overallScore: result.overallScore,
      requiredSkillScore: result.requiredSkillScore,
      preferredSkillScore: result.preferredSkillScore,
      experienceScore: result.experienceScore,
      educationScore: result.educationScore,
      projectRelevanceScore: result.projectRelevanceScore,
      missingMandatory: JSON.stringify(result.missingMandatory),
      niceToHaveGaps: JSON.stringify(result.niceToHaveGaps),
      dealBreakers: JSON.stringify(result.dealBreakers),
      evidence: JSON.stringify(result.evidence),
      verdict: result.verdict,
      explanation: result.explanation,
      suggestedPrep: JSON.stringify(result.suggestedPrep),
      fullAnalysis: JSON.stringify(result),
      modelUsed: result.modelUsed,
      tokensUsed: result.tokensUsed,
      evaluatedAt: now,
    }).run();

    // Record API usage
    db.insert(apiUsage).values({
      id: uuidv4(),
      provider: 'anthropic',
      model: result.modelUsed,
      tokensIn: result.tokensIn || 0,
      tokensOut: result.tokensOut || 0,
      estimatedCost: result.estimatedCost || 0,
      operation: 'match',
      createdAt: now,
    }).run();

    res.json({ matchResult: { id: matchId, ...result }, cached: false });
  } catch (err: any) {
    logger.error('Claude evaluation failed', err);
    res.status(500).json({
      error: 'AI evaluation failed',
      message: err.message,
      suggestion: 'Check your ANTHROPIC_API_KEY in the .env file.',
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

  if (!jobIds || !Array.isArray(jobIds) || jobIds.length === 0) {
    const unscored = db.select({ id: jobs.id })
      .from(jobs)
      .where(sql`NOT EXISTS (SELECT 1 FROM match_results WHERE match_results.job_id = ${jobs.id} AND match_results.resume_version = ${resume.version}) AND ${jobs.description} IS NOT NULL`)
      .limit(max)
      .all();
    jobIds = unscored.map(j => j.id);
  }

  const toEvaluate = jobIds.slice(0, max);
  if (toEvaluate.length === 0) {
    res.json({
      message: 'All available jobs are already matched against your active resume!',
      evaluated: 0,
      skipped: 0,
      failed: 0,
      results: [],
    });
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

  const results: any[] = [];
  let evaluated = 0;
  let skipped = 0;
  let failed = 0;

  for (const jobId of toEvaluate) {
    const job = db.select().from(jobs).where(eq(jobs.id, jobId)).get();
    if (!job || !job.description) {
      skipped++;
      continue;
    }

    try {
      const match = await evaluateJobMatch(job, resume, rubric);
      const matchId = uuidv4();
      const now = new Date().toISOString();

      db.delete(matchResults).where(sql`${matchResults.jobId} = ${jobId} AND ${matchResults.resumeVersion} = ${resume.version}`).run();

      db.insert(matchResults).values({
        id: matchId,
        jobId,
        resumeId: resume.id,
        resumeVersion: resume.version,
        descriptionHash: job.descriptionHash || '',
        overallScore: match.overallScore,
        requiredSkillScore: match.requiredSkillScore,
        preferredSkillScore: match.preferredSkillScore,
        experienceScore: match.experienceScore,
        educationScore: match.educationScore,
        projectRelevanceScore: match.projectRelevanceScore,
        missingMandatory: JSON.stringify(match.missingMandatory),
        niceToHaveGaps: JSON.stringify(match.niceToHaveGaps),
        dealBreakers: JSON.stringify(match.dealBreakers),
        evidence: JSON.stringify(match.evidence),
        verdict: match.verdict,
        explanation: match.explanation,
        suggestedPrep: JSON.stringify(match.suggestedPrep),
        fullAnalysis: JSON.stringify(match),
        modelUsed: match.modelUsed,
        tokensUsed: match.tokensUsed,
        evaluatedAt: now,
      }).run();

      evaluated++;
      results.push({ jobId, overallScore: match.overallScore, verdict: match.verdict });
    } catch (err) {
      logger.error(`Batch match failed for job ${jobId}`, err);
      failed++;
    }
  }

  res.json({
    message: `Evaluated ${evaluated} jobs against active resume.`,
    evaluated,
    skipped,
    failed,
    results,
  });
}));

// GET /api/matching/:jobId — Get match result for a job
router.get('/:jobId', asyncHandler(async (req: Request, res: Response) => {
  const match = db.select().from(matchResults)
    .where(eq(matchResults.jobId, req.params.jobId))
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
