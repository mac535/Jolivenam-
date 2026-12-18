import Anthropic from '@anthropic-ai/sdk';
import { v4 as uuidv4 } from 'uuid';
import { sql, eq } from 'drizzle-orm';
import { config } from '../../utils/config.js';
import { logger } from '../../utils/logger.js';
import { db } from '../../db/index.js';
import { matchResults, apiUsage, settings } from '../../db/schema.js';

export interface MatchResult {
  overallScore: number;
  requiredSkillScore: number;
  preferredSkillScore: number;
  experienceScore: number;
  educationScore: number;
  projectRelevanceScore: number;
  missingMandatory: string[];
  niceToHaveGaps: string[];
  dealBreakers: string[];
  evidence: string[];
  verdict: 'strong_match' | 'good_match' | 'partial_match' | 'weak_match' | 'ineligible';
  explanation: string;
  suggestedPrep: string[];
  resumeEdits?: string[];
  modelUsed: string;
  tokensUsed: number;
  tokensIn?: number;
  tokensOut?: number;
  estimatedCost?: number;
}

const SYSTEM_PROMPT = `You are a brutally honest senior technical recruiter and hiring manager deciding whether to shortlist this candidate for an interview callback. Your role is to rigorously compare the candidate's resume against the job description and produce a strict, calibrated assessment.

CRITICAL RULES:
1. Do NOT inflate scores. Ask yourself: "Would a real recruiter shortlist this resume for an interview?"
   - 85-100 (strong_match): High probability of an interview callback; nearly all mandatory skills and project/domain expectations are directly evidenced in the resume.
   - 70-84 (good_match): Competitive candidate; meets core requirements with only minor gaps.
   - 50-69 (partial_match): Unlikely to get a callback without stronger alignment; missing 1-2 core requirements.
   - 0-49 (weak_match / ineligible): Would be screened out.
2. Strict score caps: If any mandatory skill/requirement is clearly missing, cap overallScore at <= 55. If any deal-breaker exists (e.g., 4+ years experience required for a student/fresher, wrong degree/branch, citizenship/clearance restriction), cap overallScore at <= 30 and set verdict to "ineligible".
3. A missing skill is not automatically a confirmed lack — distinguish absent resume evidence from explicit mismatch.
4. Do not award points merely because a technology appears in a job title; require concrete project, internship, or work evidence in the resume.
5. For internships and fresher roles, judge appropriately — don't penalize for lack of years of professional experience, but DO check stack, CS fundamentals, and project depth.
6. Check degree & batch eligibility for a B.Tech CS/IT / Engineering graduate (2027 pass-out / fresher): if the JD explicitly requires a non-engineering/unrelated degree (e.g., CA, MBBS, MBA-only), an earlier graduation batch only (e.g., 2024/2025 only), or 2+ years of full-time experience, report it as a deal-breaker (ineligible, overallScore <= 30). If it accepts B.Tech/B.E. CS/IT or engineering graduates/2027 batch, note that in evidence.
7. If the job description is incomplete or vague, state that the assessment is provisional.
8. Do NOT generate fake match percentages from vague keyword counts.

You MUST respond with valid JSON matching the schema exactly. No markdown, no code blocks, just raw JSON.`;

function buildUserPrompt(job: any, resume: any, rubric: any): string {
  return `Evaluate this job against my resume using the following weighted rubric:

SCORING RUBRIC (weights):
- Required Technical Skills: ${rubric.required_technical_skills || 30}%
- Relevant Project & Practical Experience: ${rubric.project_experience || 20}%
- Education & Eligibility: ${rubric.education_eligibility || 20}%
- Role-Specific Experience Requirements: ${rubric.role_experience || 20}%
- Preferred Skills & Additional Qualifications: ${rubric.preferred_skills || 10}%

=== JOB LISTING ===
Title: ${job.title}
Company: ${job.company}
Location: ${job.location || 'Not specified'}
Employment Type: ${job.employmentType || 'Not specified'}
Experience Required: ${job.experienceRequired || 'Not specified'}
Education Required: ${job.educationRequired || 'Not specified'}
Graduation Year: ${job.graduationYear || 'Not specified'}

Job Description:
${job.description || 'No description available'}

Required Qualifications:
${job.requiredQualifications || 'Not explicitly listed'}

Preferred Qualifications:
${job.preferredQualifications || 'Not explicitly listed'}

=== MY RESUME ===
${resume.extractedText}

=== REQUIRED OUTPUT FORMAT ===
Respond with a JSON object with exactly these fields:
{
  "overallScore": <number 0-100>,
  "requiredSkillScore": <number 0-100>,
  "preferredSkillScore": <number 0-100>,
  "experienceScore": <number 0-100>,
  "educationScore": <number 0-100>,
  "projectRelevanceScore": <number 0-100>,
  "missingMandatory": ["<skill or requirement I clearly lack>"],
  "niceToHaveGaps": ["<desirable but not essential gaps>"],
  "dealBreakers": ["<requirements I definitively cannot meet, e.g. citizenship, years of experience>"],
  "evidence": ["<specific resume evidence supporting this assessment>"],
  "verdict": "<one of: strong_match, good_match, partial_match, weak_match, ineligible>",
  "explanation": "<2-3 sentence brutally honest explanation of why I should or shouldn't apply>",
  "suggestedPrep": ["<topics to study/prepare before applying>"],
  "resumeEdits": ["<specific, honest edits to skills, summary, or project bullets on my resume to better align with this JD without fabricating experience>"]
}`;
}

/**
 * Intelligent local heuristic matcher used as Stage 1 pre-filter and offline fallback
 * when neither OPENROUTER_API_KEY nor ANTHROPIC_API_KEY is configured.
 */
export function evaluateLocally(job: any, resume: any, rubric: any): MatchResult {
  const jobText = `${job.title} ${job.description || ''} ${job.requiredQualifications || ''}`.toLowerCase();
  const resumeText = (resume.extractedText || '').toLowerCase();

  const commonSkills = [
    'react', 'node', 'javascript', 'typescript', 'python', 'java', 'sql', 'c++', 'go', 'golang',
    'docker', 'aws', 'kubernetes', 'html', 'css', 'git', 'linux', 'postgresql', 'mysql', 'mongodb',
    'redis', 'graphql', 'rest', 'api', 'django', 'fastapi', 'flask', 'tailwind', 'microservices'
  ];

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const skill of commonSkills) {
    if (jobText.includes(skill)) {
      if (resumeText.includes(skill)) {
        matchedSkills.push(skill);
      } else {
        missingSkills.push(skill);
      }
    }
  }

  // Detect deal-breakers (e.g. 2+ years experience for a 2027 B.Tech CS/IT fresher)
  const dealBreakers: string[] = [];
  const yearsMatch = jobText.match(/(\d+)\+?\s*years(?:\s+of)?\s+experience/i);
  if (yearsMatch) {
    const requiredYears = parseInt(yearsMatch[1], 10);
    if (requiredYears >= 2) {
      dealBreakers.push(`Job requires ${requiredYears}+ years of professional experience (ineligible for a 2027 B.Tech CS/IT fresher).`);
    }
  }

  if (jobText.includes('staff engineer') || jobText.includes('principal engineer') || jobText.includes('director')) {
    dealBreakers.push('Senior leadership or Staff-level position not suitable for fresh graduates.');
  }

  // Calculate scores
  const skillRatio = matchedSkills.length + missingSkills.length > 0 
    ? matchedSkills.length / (matchedSkills.length + missingSkills.length) 
    : 0.75;
  
  const reqSkillScore = Math.round(skillRatio * 100);
  const projScore = Math.min(100, Math.round((matchedSkills.length * 15) + 30));
  const eduScore = job.isGovernment || job.fresherEligible || job.isInternship ? 95 : 85;
  const expScore = dealBreakers.length > 0 ? 15 : job.isInternship || job.fresherEligible ? 85 : 60;
  const prefSkillScore = Math.max(40, Math.min(90, reqSkillScore - 10));

  const wReq = (rubric.required_technical_skills || 30) / 100;
  const wProj = (rubric.project_experience || 20) / 100;
  const wEdu = (rubric.education_eligibility || 20) / 100;
  const wExp = (rubric.role_experience || 20) / 100;
  const wPref = (rubric.preferred_skills || 10) / 100;

  let overallScore = Math.round(
    reqSkillScore * wReq +
    projScore * wProj +
    eduScore * wEdu +
    expScore * wExp +
    prefSkillScore * wPref
  );

  if (dealBreakers.length > 0) {
    overallScore = Math.min(35, overallScore);
  }

  let verdict: MatchResult['verdict'] = 'partial_match';
  if (dealBreakers.length > 0) verdict = 'ineligible';
  else if (overallScore >= 80) verdict = 'strong_match';
  else if (overallScore >= 65) verdict = 'good_match';
  else if (overallScore >= 45) verdict = 'partial_match';
  else verdict = 'weak_match';

  const evidence = matchedSkills.map(s => `Verified resume evidence for '${s}' technical proficiency.`);
  if (resumeText.includes('b.tech') || resumeText.includes('engineering')) {
    evidence.push('Degree track matches engineering education requirement.');
  }

  const suggestedPrep = missingSkills.slice(0, 3).map(s => `Review ${s} fundamentals and build a working demo`);
  if (suggestedPrep.length === 0) {
    suggestedPrep.push('Prepare for technical coding round and system design fundamentals');
  }

  let explanation = '';
  if (dealBreakers.length > 0) {
    explanation = `Candidate is ineligible due to strict experience constraints: ${dealBreakers[0]}`;
  } else if (overallScore >= 75) {
    explanation = `Strong alignment with role technical stack (${matchedSkills.slice(0, 4).join(', ')}). Your projects provide solid practical evidence for this opening.`;
  } else {
    explanation = `Moderate alignment. While your foundational stack aligns, key requirements like ${missingSkills.slice(0, 3).join(', ') || 'specialized experience'} are absent from your resume.`;
  }

  const resumeEdits: string[] = [];
  if (missingSkills.length > 0) {
    resumeEdits.push(`Add or highlight any real experience with ${missingSkills.slice(0, 3).join(', ')} in your Skills & Projects sections if you have used them.`);
  }
  if (matchedSkills.length > 0) {
    resumeEdits.push(`Mirror exact JD keywords (${matchedSkills.slice(0, 4).join(', ')}) near the top of your resume summary.`);
  }

  return {
    overallScore: clamp(overallScore, 0, 100),
    requiredSkillScore: clamp(reqSkillScore, 0, 100),
    preferredSkillScore: clamp(prefSkillScore, 0, 100),
    experienceScore: clamp(expScore, 0, 100),
    educationScore: clamp(eduScore, 0, 100),
    projectRelevanceScore: clamp(projScore, 0, 100),
    missingMandatory: missingSkills.slice(0, 5),
    niceToHaveGaps: missingSkills.slice(5, 8),
    dealBreakers,
    evidence,
    verdict,
    explanation,
    suggestedPrep,
    resumeEdits,
    modelUsed: 'heuristic-local (Configure OPENROUTER_API_KEY or ANTHROPIC_API_KEY for AI matching)',
    tokensUsed: 0,
    tokensIn: 0,
    tokensOut: 0,
    estimatedCost: 0,
  };
}

function normalizeLlmMatchResult(
  rawText: string,
  model: string,
  tokensIn: number,
  tokensOut: number,
  estimatedCost: number
): MatchResult {
  let jsonStr = rawText.trim();
  if (jsonStr.startsWith('```')) {
    jsonStr = jsonStr.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
  }
  const parsed = JSON.parse(jsonStr);

  return {
    overallScore: clamp(parsed.overallScore ?? 0, 0, 100),
    requiredSkillScore: clamp(parsed.requiredSkillScore ?? 0, 0, 100),
    preferredSkillScore: clamp(parsed.preferredSkillScore ?? 0, 0, 100),
    experienceScore: clamp(parsed.experienceScore ?? 0, 0, 100),
    educationScore: clamp(parsed.educationScore ?? 0, 0, 100),
    projectRelevanceScore: clamp(parsed.projectRelevanceScore ?? 0, 0, 100),
    missingMandatory: Array.isArray(parsed.missingMandatory) ? parsed.missingMandatory : [],
    niceToHaveGaps: Array.isArray(parsed.niceToHaveGaps) ? parsed.niceToHaveGaps : [],
    dealBreakers: Array.isArray(parsed.dealBreakers) ? parsed.dealBreakers : [],
    evidence: Array.isArray(parsed.evidence) ? parsed.evidence : [],
    verdict: validateVerdict(parsed.verdict),
    explanation: parsed.explanation || 'No explanation provided',
    suggestedPrep: Array.isArray(parsed.suggestedPrep) ? parsed.suggestedPrep : [],
    resumeEdits: Array.isArray(parsed.resumeEdits) ? parsed.resumeEdits : [],
    modelUsed: model,
    tokensUsed: tokensIn + tokensOut,
    tokensIn,
    tokensOut,
    estimatedCost,
  };
}

async function callOpenRouterModel(
  job: any,
  resume: any,
  rubric: any,
  model: string
): Promise<MatchResult> {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.openrouterApiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': config.corsOrigin || 'http://localhost:5173',
      'X-Title': 'JoliAnveshikkam Job Matcher',
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 2000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(job, resume, rubric) },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`OpenRouter HTTP ${response.status}: ${errText.slice(0, 200)}`);
  }

  const data: any = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('Empty response from OpenRouter');
  }

  const tokensIn = data?.usage?.prompt_tokens ?? 0;
  const tokensOut = data?.usage?.completion_tokens ?? 0;
  const estimatedCost = typeof data?.usage?.cost === 'number' ? data.usage.cost : 0;

  return normalizeLlmMatchResult(content, `openrouter:${model}`, tokensIn, tokensOut, estimatedCost);
}

export async function evaluateWithOpenRouter(job: any, resume: any, rubric: any): Promise<MatchResult | null> {
  if (!config.openrouterApiKey) return null;
  const primary = config.openrouterModel;
  const fallback = config.openrouterFallbackModel;
  try {
    logger.info(`Screening job "${job.title}" at "${job.company}" via OpenRouter (${primary})`);
    return await callOpenRouterModel(job, resume, rubric, primary);
  } catch (primaryErr: any) {
    logger.warn(`OpenRouter primary (${primary}) failed: ${primaryErr.message}`);
    if (fallback && fallback !== primary) {
      try {
        logger.info(`Retrying "${job.title}" via OpenRouter fallback (${fallback})`);
        return await callOpenRouterModel(job, resume, rubric, fallback);
      } catch (fallbackErr: any) {
        logger.warn(`OpenRouter fallback (${fallback}) failed: ${fallbackErr.message}`);
      }
    }
  }
  return null;
}

export async function evaluateWithClaude(job: any, resume: any, rubric: any): Promise<MatchResult | null> {
  if (!config.anthropicApiKey) return null;
  try {
    const client = new Anthropic({ apiKey: config.anthropicApiKey });
    const model = config.claudeModel;

    logger.info(`Evaluating job "${job.title}" at "${job.company}" with Claude (${model})`);

    const response = await client.messages.create({
      model,
      max_tokens: 2000,
      system: SYSTEM_PROMPT,
      messages: [
        { role: 'user', content: buildUserPrompt(job, resume, rubric) },
      ],
    });

    const textContent = response.content.find(c => c.type === 'text');
    if (!textContent || textContent.type !== 'text') {
      throw new Error('No text response from Claude');
    }

    const tokensIn = response.usage?.input_tokens ?? 0;
    const tokensOut = response.usage?.output_tokens ?? 0;
    const estimatedCost = (tokensIn * 0.000003) + (tokensOut * 0.000015);

    return normalizeLlmMatchResult(textContent.text, model, tokensIn, tokensOut, estimatedCost);
  } catch (err: any) {
    logger.warn(`Claude API evaluation failed (${err.message}).`);
    return null;
  }
}

export async function evaluateJobMatch(job: any, resume: any, rubric: any): Promise<MatchResult> {
  // Single-job evaluation: prefer Claude Sonnet for maximum accuracy, then OpenRouter, then local heuristic
  const claudeResult = await evaluateWithClaude(job, resume, rubric);
  if (claudeResult) return claudeResult;

  const openrouterResult = await evaluateWithOpenRouter(job, resume, rubric);
  if (openrouterResult) return openrouterResult;

  if (!config.anthropicApiKey && !config.openrouterApiKey) {
    logger.info(`No AI API key configured. Using local heuristic evaluator for "${job.title}".`);
  }
  return evaluateLocally(job, resume, rubric);
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function validateVerdict(verdict: string): MatchResult['verdict'] {
  const valid: MatchResult['verdict'][] = ['strong_match', 'good_match', 'partial_match', 'weak_match', 'ineligible'];
  return valid.includes(verdict as any) ? (verdict as MatchResult['verdict']) : 'partial_match';
}

export function getActiveRubric(): Record<string, number> {
  const rubricSetting = db.select().from(settings).where(eq(settings.key, 'scoring_rubric')).get();
  return rubricSetting ? JSON.parse(rubricSetting.value) : {
    required_technical_skills: 30,
    project_experience: 20,
    education_eligibility: 20,
    role_experience: 20,
    preferred_skills: 10,
  };
}

export function saveMatchResult(job: any, resume: any, result: MatchResult): string {
  const matchId = uuidv4();
  const now = new Date().toISOString();

  db.delete(matchResults)
    .where(sql`${matchResults.jobId} = ${job.id} AND ${matchResults.resumeVersion} = ${resume.version}`)
    .run();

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

  if (!result.modelUsed.startsWith('heuristic-local')) {
    const provider = result.modelUsed.startsWith('openrouter:') ? 'openrouter' : 'anthropic';
    db.insert(apiUsage).values({
      id: uuidv4(),
      provider,
      model: result.modelUsed,
      tokensIn: result.tokensIn || 0,
      tokensOut: result.tokensOut || 0,
      estimatedCost: result.estimatedCost || 0,
      operation: 'match',
      createdAt: now,
    }).run();
  }

  return matchId;
}
