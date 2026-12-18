import { v4 as uuidv4 } from 'uuid';
import { db } from '../../db/index.js';
import { jobs, jobSources, sources, scans, resumes } from '../../db/schema.js';
import { eq, sql, desc } from 'drizzle-orm';
import { logger } from '../../utils/logger.js';
import { config } from '../../utils/config.js';
import { SourceAdapter, DiscoveredJob } from './adapter.js';
import { GoogleSearchAdapter } from './google-search.js';
import { JobdexoAdapter } from './jobdexo.js';
import { LinkedInAdapter } from './linkedin.js';
import { GovernmentJobsAdapter } from './government.js';
import { CompanyCareerAdapter } from './company-career.js';
import { checkDuplicate, normalizeCompanyName, hashDescription } from '../dedup/deduplicator.js';
import { evaluateJobMatch, evaluateLocally, getActiveRubric, saveMatchResult } from '../matching/claude.js';

/**
 * Discovery Manager — orchestrates all source adapters,
 * deduplicates results, and stores discovered jobs.
 */
class DiscoveryManager {
  private adapters: Map<string, SourceAdapter> = new Map();
  private scanning = false;

  constructor() {
    // Register all source adapters
    this.registerAdapter(new GoogleSearchAdapter());
    this.registerAdapter(new JobdexoAdapter());
    this.registerAdapter(new LinkedInAdapter());
    this.registerAdapter(new GovernmentJobsAdapter());
    this.registerAdapter(new CompanyCareerAdapter());
  }

  registerAdapter(adapter: SourceAdapter) {
    this.adapters.set(adapter.type, adapter);
    logger.info(`Registered source adapter: ${adapter.name} (${adapter.type})`);
  }

  getAdapter(type: string): SourceAdapter | undefined {
    return this.adapters.get(type);
  }

  getAllAdapters(): SourceAdapter[] {
    return Array.from(this.adapters.values());
  }

  isScanning(): boolean {
    return this.scanning;
  }

  /**
   * Start a discovery scan — runs in background.
   * @param scanId Unique scan ID for tracking
   * @param sourceId Optional: scan only this source. Null = scan all enabled sources.
   */
  async startScan(scanId: string, sourceId: string | null) {
    if (this.scanning) {
      logger.warn('Scan already in progress');
      return;
    }

    this.scanning = true;
    const now = new Date().toISOString();

    try {
      // Get enabled sources
      const enabledSources = sourceId
        ? db.select().from(sources).where(eq(sources.id, sourceId)).all()
        : db.select().from(sources).where(eq(sources.enabled, true)).all();

      if (enabledSources.length === 0) {
        logger.warn('No enabled sources to scan');
        db.insert(scans).values({
          id: scanId,
          status: 'completed',
          startedAt: now,
          completedAt: now,
          errors: JSON.stringify(['No enabled sources']),
        }).run();
        return;
      }

      let totalNew = 0;
      let totalFound = 0;
      let totalDuplicates = 0;
      const allErrors: string[] = [];

      for (const source of enabledSources) {
        const adapter = this.adapters.get(source.type);
        if (!adapter) {
          allErrors.push(`No adapter found for source type: ${source.type}`);
          continue;
        }

        // Create scan record for this source
        const sourceScanId = uuidv4();
        db.insert(scans).values({
          id: sourceScanId,
          sourceId: source.id,
          sourceName: source.name,
          status: 'running',
          startedAt: new Date().toISOString(),
        }).run();

        try {
          const sourceConfig = source.config ? JSON.parse(source.config) : {};
          const result = await adapter.discover(sourceConfig);

          let newCount = 0;
          let dupCount = 0;

          for (const discoveredJob of result.jobs) {
            const { inserted, isDuplicate } = this.storeJob(discoveredJob);
            if (inserted) newCount++;
            if (isDuplicate) dupCount++;
          }

          totalFound += result.jobs.length;
          totalNew += newCount;
          totalDuplicates += dupCount;
          allErrors.push(...result.errors);

          // Update scan record
          db.update(scans).set({
            status: result.errors.length > 0 ? 'partial' : 'completed',
            completedAt: new Date().toISOString(),
            jobsFound: result.jobs.length,
            jobsNew: newCount,
            duplicatesRemoved: dupCount,
            errors: result.errors.length > 0 ? JSON.stringify(result.errors) : null,
          }).where(eq(scans.id, sourceScanId)).run();

          // Update source last scan info
          db.update(sources).set({
            lastScanAt: new Date().toISOString(),
            lastScanStatus: result.errors.length > 0 ? 'partial' : 'success',
            lastError: result.errors.length > 0 ? result.errors[0] : null,
          }).where(eq(sources.id, source.id)).run();

          logger.info(`${source.name}: Found ${result.jobs.length}, New: ${newCount}, Duplicates: ${dupCount}`);
        } catch (err: any) {
          const error = `${source.name}: ${err.message}`;
          allErrors.push(error);

          db.update(scans).set({
            status: 'failed',
            completedAt: new Date().toISOString(),
            errors: JSON.stringify([error]),
          }).where(eq(scans.id, sourceScanId)).run();

          db.update(sources).set({
            lastScanAt: new Date().toISOString(),
            lastScanStatus: 'error',
            lastError: err.message,
          }).where(eq(sources.id, source.id)).run();

          logger.error(`Source ${source.name} failed`, err);
        }
      }

      // Create overall scan summary record
      db.insert(scans).values({
        id: scanId,
        status: allErrors.length > 0 ? 'partial' : 'completed',
        startedAt: now,
        completedAt: new Date().toISOString(),
        jobsFound: totalFound,
        jobsNew: totalNew,
        duplicatesRemoved: totalDuplicates,
        errors: allErrors.length > 0 ? JSON.stringify(allErrors) : null,
      }).run();

      logger.info(`Scan complete. Found: ${totalFound}, New: ${totalNew}, Duplicates: ${totalDuplicates}, Errors: ${allErrors.length}`);

      if (totalNew > 0) {
        await this.autoMatchNewJobs();
      }
    } catch (err: any) {
      logger.error('Scan failed', err);
      db.insert(scans).values({
        id: scanId,
        status: 'failed',
        startedAt: now,
        completedAt: new Date().toISOString(),
        errors: JSON.stringify([err.message]),
      }).run();
    } finally {
      this.scanning = false;
    }
  }

  private async autoMatchNewJobs(): Promise<void> {
    const resume = db.select().from(resumes).where(eq(resumes.isActive, true)).limit(1).get();
    if (!resume) {
      logger.info('Auto-match skipped: no active resume uploaded.');
      return;
    }

    const unscored = db.select()
      .from(jobs)
      .where(sql`NOT EXISTS (SELECT 1 FROM match_results WHERE match_results.job_id = ${jobs.id} AND match_results.resume_version = ${resume.version}) AND ${jobs.description} IS NOT NULL`)
      .orderBy(desc(jobs.discoveredAt))
      .limit(config.maxAiEvaluationsPerScan)
      .all();

    if (unscored.length === 0) return;

    const rubric = getActiveRubric();
    let aiCount = 0;
    let preFiltered = 0;

    for (const job of unscored) {
      try {
        const local = evaluateLocally(job, resume, rubric);
        if (local.dealBreakers.length > 0 || local.overallScore < 35) {
          saveMatchResult(job, resume, local);
          preFiltered++;
        } else {
          const match = await evaluateJobMatch(job, resume, rubric);
          saveMatchResult(job, resume, match);
          aiCount++;
        }
      } catch (err: any) {
        logger.warn(`Auto-match failed for "${job.title}": ${err.message}`);
      }
    }

    logger.info(`Auto-match complete: ${aiCount} AI-evaluated, ${preFiltered} pre-filtered locally.`);
  }

  private isIrrelevantRole(title: string): boolean {
    return /\b(sales|copywriter|content writer|office assistant|virtual assistant|executive assistant|telecaller|cold call|account executive|business development representative|bdr|sdr|customer support|customer service|hr recruiter|talent acquisition|social media manager|seo specialist|senior|sr\.?|staff|principal|director|vp|head of|chief)\b/i.test(title);
  }

  /**
   * Store a discovered job, handling deduplication.
   */
  public storeJob(discovered: DiscoveredJob): { inserted: boolean; isDuplicate: boolean; jobId?: string } {
    if (discovered.sourceType !== 'custom_url' && this.isIrrelevantRole(discovered.title)) {
      return { inserted: false, isDuplicate: false };
    }
    const now = new Date().toISOString();
    const dedupResult = checkDuplicate(discovered);

    if (dedupResult.action === 'insert') {
      // New job — insert
      const jobId = uuidv4();
      const descHash = discovered.description ? hashDescription(discovered.description) : null;

      db.insert(jobs).values({
        id: jobId,
        title: discovered.title,
        company: discovered.company,
        companyNormalized: normalizeCompanyName(discovered.company),
        location: discovered.location,
        locationNormalized: discovered.location?.toLowerCase(),
        country: discovered.country,
        state: discovered.state,
        city: discovered.city,
        workArrangement: discovered.workArrangement || 'unknown',
        employmentType: discovered.employmentType || 'fulltime',
        isInternship: discovered.isInternship || false,
        isGovernment: discovered.isGovernment || false,
        salaryMin: discovered.salaryMin,
        salaryMax: discovered.salaryMax,
        salaryCurrency: discovered.salaryCurrency,
        salaryPeriod: discovered.salaryPeriod,
        stipend: discovered.stipend,
        compensationDisclosed: discovered.compensationDisclosed || false,
        description: discovered.description,
        responsibilities: discovered.responsibilities,
        requiredQualifications: discovered.requiredQualifications,
        preferredQualifications: discovered.preferredQualifications,
        descriptionHash: descHash,
        experienceRequired: discovered.experienceRequired,
        experienceYearsMin: discovered.experienceYearsMin,
        experienceYearsMax: discovered.experienceYearsMax,
        educationRequired: discovered.educationRequired,
        graduationYear: discovered.graduationYear,
        fresherEligible: discovered.fresherEligible,
        applicationUrl: discovered.applicationUrl,
        applicationUrlType: discovered.applicationUrlType || 'unknown',
        postedDate: discovered.postedDate,
        applicationDeadline: discovered.applicationDeadline,
        discoveredAt: now,
        governmentOrg: discovered.governmentOrg,
        notificationNumber: discovered.notificationNumber,
        applicationFee: discovered.applicationFee,
        examProcess: discovered.examProcess,
        ageCriteria: discovered.ageCriteria,
        officialNotificationUrl: discovered.officialNotificationUrl,
        jobStatus: 'active',
        createdAt: now,
        updatedAt: now,
      }).run();

      // Record source
      db.insert(jobSources).values({
        id: uuidv4(),
        jobId,
        sourceType: discovered.sourceType,
        sourceName: discovered.sourceName,
        sourceUrl: discovered.sourceUrl,
        originalTitle: discovered.title,
        discoveredAt: now,
      }).run();

      return { inserted: true, isDuplicate: false, jobId };
    }

    if (dedupResult.action === 'merge' && dedupResult.existingJobId) {
      // Duplicate — add source link if not already tracked
      const existingSource = db.select()
        .from(jobSources)
        .where(eq(jobSources.sourceUrl, discovered.sourceUrl || ''))
        .get();

      if (!existingSource && discovered.sourceUrl) {
        db.insert(jobSources).values({
          id: uuidv4(),
          jobId: dedupResult.existingJobId,
          sourceType: discovered.sourceType,
          sourceName: discovered.sourceName,
          sourceUrl: discovered.sourceUrl,
          originalTitle: discovered.title,
          discoveredAt: now,
        }).run();
      }

      // Fill in missing applicationUrl or description if newly discovered
      const existingJob = db.select().from(jobs).where(eq(jobs.id, dedupResult.existingJobId)).get();
      if (existingJob) {
        const updates: Record<string, any> = {};
        if (discovered.applicationUrl && (!existingJob.applicationUrl || discovered.applicationUrlType === 'official' || discovered.applicationUrlType === 'ats')) {
          if (existingJob.applicationUrlType !== 'official') {
            updates.applicationUrl = discovered.applicationUrl;
            updates.applicationUrlType = discovered.applicationUrlType;
          }
        }
        if (discovered.description && !existingJob.description) {
          updates.description = discovered.description;
          updates.descriptionHash = hashDescription(discovered.description);
        }
        if (Object.keys(updates).length > 0) {
          updates.updatedAt = now;
          db.update(jobs).set(updates).where(eq(jobs.id, dedupResult.existingJobId)).run();
        }
      }

      return { inserted: false, isDuplicate: true, jobId: dedupResult.existingJobId };
    }

    return { inserted: false, isDuplicate: true };
  }
}

export const discoveryManager = new DiscoveryManager();
