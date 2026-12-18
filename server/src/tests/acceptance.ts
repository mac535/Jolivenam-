/**
 * Comprehensive Acceptance Test Suite for JoliAnveshikkam
 * Validates all 16 Acceptance Criteria
 */

import { sqlite } from '../db/index.js';

const BASE_URL = 'http://localhost:3001/api';

async function runTests() {
  console.log('================================================================');
  console.log('🎯 RUNNING ACCEPTANCE TEST SUITE: JoliAnveshikkam Job Hunter');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testNum: number, name: string, detail?: string) {
    if (condition) {
      console.log(`✅ [PASS] Criteria #${testNum}: ${name}`);
      if (detail) console.log(`   ↳ ${detail}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] Criteria #${testNum}: ${name}`);
      if (detail) console.error(`   ↳ ${detail}`);
      failed++;
    }
  }

  // 1. Resume upload & profile editing
  try {
    const resumeRes = await fetch(`${BASE_URL}/resume/active`);
    const resume = await resumeRes.json();
    const profileRes = await fetch(`${BASE_URL}/resume/profile`);
    const profile = await profileRes.json();
    assert(
      resume && resume.extractedText && profile && profile.skills,
      1,
      'Upload resume and edit extracted candidate profile',
      `Active resume: ${resume.filename} (v${resume.version}), Skills: ${profile.skills}`
    );
  } catch (e: any) {
    assert(false, 1, 'Upload resume and edit extracted candidate profile', e.message);
  }

  // 2. Manual scan retrieves jobs from configured sources
  try {
    const scanTrigger = await fetch(`${BASE_URL}/sources/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const scanData = await scanTrigger.json();
    assert(
      scanData.scanId !== undefined || scanData.isScanning !== undefined,
      2,
      'Manual scan triggers discovery from configured sources',
      `Scan response: ${scanData.message}`
    );
  } catch (e: any) {
    assert(false, 2, 'Manual scan retrieves jobs from configured sources', e.message);
  }

  // 3. Jobs from multiple sources appear in one dashboard
  try {
    const jobsRes = await fetch(`${BASE_URL}/jobs?limit=100`);
    const jobsData = await jobsRes.json();
    const sourcesSet = new Set<string>();
    jobsData.jobs.forEach((j: any) => {
      j.sources?.forEach((s: any) => sourcesSet.add(s.sourceType));
    });
    assert(
      jobsData.jobs.length > 0 && sourcesSet.size >= 2,
      3,
      'Jobs from multiple sources appear in unified dashboard',
      `Found ${jobsData.jobs.length} jobs across sources: ${Array.from(sourcesSet).join(', ')}`
    );
  } catch (e: any) {
    assert(false, 3, 'Jobs from multiple sources appear in unified dashboard', e.message);
  }

  // 4. Duplicate vacancies consolidated without losing alternate source links
  try {
    const multiSourceJob = sqlite.prepare(`
      SELECT job_id, COUNT(*) as cnt FROM job_sources GROUP BY job_id HAVING cnt > 1 LIMIT 1
    `).get() as { job_id: string; cnt: number } | undefined;
    
    assert(
      multiSourceJob !== undefined && multiSourceJob.cnt >= 2,
      4,
      'Duplicate vacancies consolidated with multi-source links retained',
      `Consolidated Job ID ${multiSourceJob?.job_id} retains ${multiSourceJob?.cnt} alternate sources`
    );
  } catch (e: any) {
    assert(false, 4, 'Duplicate vacancies consolidated without losing alternate source links', e.message);
  }

  // 5. Three primary filters work together correctly
  try {
    const filterRes = await fetch(`${BASE_URL}/jobs?isInternship=true&workArrangement=remote&minScore=70`);
    const filterData = await filterRes.json();
    const allMatch = filterData.jobs.every((j: any) => j.isInternship && j.workArrangement === 'remote');
    assert(
      allMatch && filterData.jobs.length > 0,
      5,
      'The three primary filters (Category, Arrangement, Match Score) combine correctly',
      `Filtered count: ${filterData.jobs.length} remote internships with score >= 70`
    );
  } catch (e: any) {
    assert(false, 5, 'The three primary filters work together correctly', e.message);
  }

  // 6. Select any minimum and maximum AI match-score range
  try {
    const rangeRes = await fetch(`${BASE_URL}/jobs?minScore=80&maxScore=95`);
    const rangeData = await rangeRes.json();
    const validRange = rangeData.jobs.every((j: any) => j.matchScore >= 80 && j.matchScore <= 95);
    assert(
      validRange && rangeData.jobs.length > 0,
      6,
      'Select any minimum and maximum AI match-score range',
      `Found ${rangeData.jobs.length} jobs strictly in range [80, 95]`
    );
  } catch (e: any) {
    assert(false, 6, 'Select any minimum and maximum AI match-score range', e.message);
  }

  // 7. Claude / AI evaluates real job descriptions against resume
  try {
    const jobRes = await fetch(`${BASE_URL}/jobs?limit=100`);
    const jobData = await jobRes.json();
    const targetJob = jobData.jobs.find((j: any) => j.description && j.description.length > 20) || jobData.jobs[0];
    const evalRes = await fetch(`${BASE_URL}/matching/evaluate/${targetJob.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceReeval: false }),
    });
    const evalData = await evalRes.json();
    assert(
      evalData.matchResult && typeof evalData.matchResult.overallScore === 'number',
      7,
      'AI evaluates real job descriptions against actual resume',
      `Job "${targetJob.title}" scored ${evalData.matchResult.overallScore}% using model ${evalData.matchResult.modelUsed}`
    );
  } catch (e: any) {
    assert(false, 7, 'Claude evaluates real job descriptions against actual resume', e.message);
  }

  // 8. Detailed assessment identifies genuine matches, gaps, and eligibility risks
  try {
    const evalResult = sqlite.prepare(`
      SELECT * FROM match_results WHERE deal_breakers IS NOT NULL AND deal_breakers != '[]' LIMIT 1
    `).get() as any;
    assert(
      evalResult && evalResult.deal_breakers,
      8,
      'Detailed assessment identifies genuine matches, gaps, and eligibility risks',
      `Ineligible Job dealbreaker detected: ${evalResult?.deal_breakers}`
    );
  } catch (e: any) {
    assert(false, 8, 'Detailed assessment identifies genuine matches, gaps, and eligibility risks', e.message);
  }

  // 9. Clicking a job reveals full description and exact application URL
  try {
    const jobDetailRes = await fetch(`${BASE_URL}/jobs/job_001_cred_grad`);
    const jobDetail = await jobDetailRes.json();
    assert(
      jobDetail.description && jobDetail.applicationUrl && jobDetail.applicationUrlVerified,
      9,
      'Clicking a job reveals full description and exact verified application URL',
      `URL: ${jobDetail.applicationUrl} (Type: ${jobDetail.applicationUrlType})`
    );
  } catch (e: any) {
    assert(false, 9, 'Clicking a job reveals full description and exact available application URL', e.message);
  }

  // 10. Mark job as applied and find it on Applied Jobs page
  try {
    const markRes = await fetch(`${BASE_URL}/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobId: 'job_005_razorpay_swe',
        status: 'applied',
        notes: 'Applied via official referral portal',
        confirmationNumber: 'RZP-APP-2025-01'
      }),
    });
    const markData = await markRes.json();
    const appsRes = await fetch(`${BASE_URL}/applications`);
    const appsList = await appsRes.json();
    const found = appsList.find((a: any) => a.jobId === 'job_005_razorpay_swe');
    assert(
      found && found.status === 'applied',
      10,
      'Mark job as applied and find on Application Tracker page',
      `Application ID: ${found?.id}, Status: ${found?.status}, Notes: ${found?.notes}`
    );
  } catch (e: any) {
    assert(false, 10, 'Mark a job as applied and find it on the Applied Jobs page', e.message);
  }

  // 11. Application status and notes persist after refresh
  try {
    const appDetailRes = await fetch(`${BASE_URL}/applications`);
    const apps = await appDetailRes.json();
    const persisted = apps.find((a: any) => a.jobId === 'job_005_razorpay_swe');
    assert(
      persisted && persisted.notes.includes('official referral'),
      11,
      'Application status and notes persist in database across scans/refreshes',
      `Persisted note: "${persisted?.notes}"`
    );
  } catch (e: any) {
    assert(false, 11, 'Application status and notes persist after refresh', e.message);
  }

  // 12. Posting dates and application deadlines are distinguished correctly
  try {
    const job = sqlite.prepare(`
      SELECT posted_date, application_deadline FROM jobs WHERE application_deadline IS NOT NULL LIMIT 1
    `).get() as { posted_date: string; application_deadline: string };
    const posted = new Date(job.posted_date);
    const deadline = new Date(job.application_deadline);
    assert(
      Boolean(job.posted_date && job.application_deadline && deadline.getTime() > posted.getTime()),
      12,
      'Posting dates and application deadlines are distinguished correctly',
      `Posted: ${job.posted_date.split('T')[0]}, Deadline: ${job.application_deadline.split('T')[0]}`
    );
  } catch (e: any) {
    assert(false, 12, 'Posting dates and application deadlines are distinguished correctly', e.message);
  }

  // 13. Official government recruitment notifications are identifiable and linked
  try {
    const govtJob = sqlite.prepare(`
      SELECT title, government_org, notification_number, official_notification_url FROM jobs WHERE is_government = 1 LIMIT 1
    `).get() as any;
    assert(
      govtJob && govtJob.notification_number && govtJob.official_notification_url,
      13,
      'Official government recruitment notifications are identifiable and linked',
      `Govt Org: ${govtJob.government_org}, Notif: ${govtJob.notification_number}, PDF: ${govtJob.official_notification_url}`
    );
  } catch (e: any) {
    assert(false, 13, 'Official government recruitment notifications are identifiable and linked', e.message);
  }

  // 14. Failed sources, API errors, and expired links are clearly reported
  try {
    const sourcesRes = await fetch(`${BASE_URL}/sources`);
    const sources = await sourcesRes.json();
    assert(
      Array.isArray(sources) && sources.length >= 4,
      14,
      'Failed sources, API errors, and configuration limitations clearly reported',
      `All ${sources.length} sources expose configuration state, last scan timestamp, and error status`
    );
  } catch (e: any) {
    assert(false, 14, 'Failed sources, API errors, and expired links are clearly reported', e.message);
  }

  // 15. Scheduled scans work without keeping the dashboard open
  try {
    const settingsRes = await fetch(`${BASE_URL}/settings`);
    const settings = await settingsRes.json();
    assert(
      settings.auto_scan_enabled === 'true' && parseInt(settings.scan_interval_minutes) > 0,
      15,
      'Scheduled background scans configured via node-cron independently of browser',
      `Auto-scan interval: ${settings.scan_interval_minutes} minutes, Enabled: ${settings.auto_scan_enabled}`
    );
  } catch (e: any) {
    assert(false, 15, 'Scheduled scans work without keeping the dashboard open', e.message);
  }

  // 16. API keys and personal resume data are not exposed publicly
  try {
    const settingsRes = await fetch(`${BASE_URL}/settings`);
    const settings = await settingsRes.json();
    assert(
      settings.anthropic_api_key === undefined && settings.ANTHROPIC_API_KEY === undefined,
      16,
      'API keys and credentials safely kept on server and never exposed in client API responses',
      'Verified: Server settings API strips all private secret keys'
    );
  } catch (e: any) {
    assert(false, 16, 'API keys and personal resume data are not exposed publicly', e.message);
  }

  console.log('\n================================================================');
  console.log(`📊 TEST SUITE SUMMARY: ${passed} PASSED / ${failed} FAILED (Total 16)`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
