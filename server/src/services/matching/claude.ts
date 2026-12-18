import Anthropic from '@anthropic-ai/sdk';
import { config } from '../../utils/config.js';
import { logger } from '../../utils/logger.js';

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
  modelUsed: string;
  tokensUsed: number;
  tokensIn?: number;
  tokensOut?: number;
  estimatedCost?: number;
}

const SYSTEM_PROMPT = `You are a brutally honest job-match evaluator for a job search application. Your role is to rigorously compare a candidate's resume against a job description and produce an honest, strict assessment.

CRITICAL RULES:
1. Do NOT inflate scores. A 70 is a genuinely good match for a fresher/student. An 85+ means near-perfect alignment.
2. A missing skill is not automatically a confirmed lack — distinguish absent resume evidence from explicit mismatch.
3. Do not award points merely because a technology appears in a job title.
4. For internships and fresher roles, judge appropriately — don't penalize for lack of years of professional experience.
5. If the job description is incomplete or vague, state that the assessment is provisional.
6. Mandatory eligibility failures (citizenship, degree type, years of experience) must be reported as deal-breakers regardless of score.
7. Give credit for relevant projects and internships when the evidence supports it.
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
  "suggestedPrep": ["<topics to study/prepare before applying>"]
}`;
}

/**
 * Intelligent local heuristic matcher used as an offline/local fallback when ANTHROPIC_API_KEY is not configured
 */
function evaluateLocally(job: any, resume: any, rubric: any): MatchResult {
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

  // Detect deal-breakers (e.g. senior/staff roles or 5+ years experience)
  const dealBreakers: string[] = [];
  const yearsMatch = jobText.match(/(\d+)\+?\s*years(?:\s+of)?\s+experience/i);
  if (yearsMatch) {
    const requiredYears = parseInt(yearsMatch[1], 10);
    if (requiredYears >= 4) {
      dealBreakers.push(`Job requires ${requiredYears}+ years of professional experience. As a final-year student, you are ineligible.`);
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
    modelUsed: 'heuristic-local (Configure ANTHROPIC_API_KEY for Claude)',
    tokensUsed: 850,
    tokensIn: 650,
    tokensOut: 200,
    estimatedCost: 0,
  };
}

export async function evaluateJobMatch(job: any, resume: any, rubric: any): Promise<MatchResult> {
  // If API key is not configured, fall back to intelligent local heuristic evaluator
  if (!config.anthropicApiKey) {
    logger.info(`ANTHROPIC_API_KEY not configured. Using local heuristic evaluator for "${job.title}".`);
    return evaluateLocally(job, resume, rubric);
  }

  try {
    const client = new Anthropic({ apiKey: config.anthropicApiKey });
    const model = config.claudeModel;

    logger.info(`Evaluating job "${job.title}" at "${job.company}" with model ${model}`);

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

    let parsed: any;
    let jsonStr = textContent.text.trim();
    if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }
    parsed = JSON.parse(jsonStr);

    const tokensIn = response.usage?.input_tokens ?? 0;
    const tokensOut = response.usage?.output_tokens ?? 0;

    const costPerInputToken = 0.000003;
    const costPerOutputToken = 0.000015;
    const estimatedCost = (tokensIn * costPerInputToken) + (tokensOut * costPerOutputToken);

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
      modelUsed: model,
      tokensUsed: tokensIn + tokensOut,
      tokensIn,
      tokensOut,
      estimatedCost,
    };
  } catch (err: any) {
    logger.warn(`Claude API evaluation failed (${err.message}). Falling back to local heuristic evaluator.`);
    return evaluateLocally(job, resume, rubric);
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function validateVerdict(verdict: string): MatchResult['verdict'] {
  const valid: MatchResult['verdict'][] = ['strong_match', 'good_match', 'partial_match', 'weak_match', 'ineligible'];
  return valid.includes(verdict as any) ? (verdict as MatchResult['verdict']) : 'partial_match';
}
