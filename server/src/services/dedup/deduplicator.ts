import crypto from 'crypto';
import { logger } from '../../utils/logger.js';
import { db } from '../../db/index.js';
import { jobs, jobSources } from '../../db/schema.js';
import { eq, and, like, sql } from 'drizzle-orm';
import type { DiscoveredJob } from '../discovery/adapter.js';

/**
 * Deduplication engine.
 * Prevents the same vacancy from appearing multiple times by normalizing
 * and comparing job data across multiple dimensions.
 */

export function normalizeCompanyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(inc|ltd|llc|pvt|private|limited|corporation|corp|co|company|technologies|tech|solutions|services|consulting|consultancy|group|india)\b/gi, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/\b(sr|senior|jr|junior|lead|principal|staff|i{1,3}|[0-9]+)\b/g, '')
    .replace(/[-–—|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hashDescription(description: string): string {
  const normalized = description
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^a-z0-9 ]/g, '')
    .trim();
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}

export function computeSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;

  const wordsA = new Set(a.toLowerCase().split(/\s+/));
  const wordsB = new Set(b.toLowerCase().split(/\s+/));

  const intersection = new Set([...wordsA].filter(w => wordsB.has(w)));
  const union = new Set([...wordsA, ...wordsB]);

  return union.size > 0 ? intersection.size / union.size : 0;
}

export interface DeduplicationResult {
  isNew: boolean;
  existingJobId?: string;
  action: 'insert' | 'merge' | 'skip';
}

export function checkDuplicate(job: DiscoveredJob): DeduplicationResult {
  const companyNorm = normalizeCompanyName(job.company);
  const titleNorm = normalizeTitle(job.title);

  // Strategy 1: Exact URL match
  if (job.applicationUrl) {
    const urlMatch = db.select()
      .from(jobSources)
      .where(eq(jobSources.sourceUrl, job.applicationUrl))
      .get();

    if (urlMatch) {
      return { isNew: false, existingJobId: urlMatch.jobId, action: 'merge' };
    }
  }

  // Strategy 2: Same normalized company + similar title + same location
  const candidates = db.select()
    .from(jobs)
    .where(eq(jobs.companyNormalized, companyNorm))
    .all();

  for (const candidate of candidates) {
    const candidateTitleNorm = normalizeTitle(candidate.title);

    // Check title similarity
    const titleSimilarity = computeSimilarity(titleNorm, candidateTitleNorm);

    if (titleSimilarity > 0.7) {
      // Also check location match (if both have locations)
      if (job.location && candidate.location) {
        const locSimilarity = computeSimilarity(
          (job.location || '').toLowerCase(),
          (candidate.location || '').toLowerCase()
        );
        if (locSimilarity > 0.5 || titleSimilarity > 0.9) {
          return { isNew: false, existingJobId: candidate.id, action: 'merge' };
        }
      } else {
        // No location to compare — rely on title + company
        if (titleSimilarity > 0.85) {
          return { isNew: false, existingJobId: candidate.id, action: 'merge' };
        }
      }
    }
  }

  // Strategy 3: Description hash match
  if (job.description) {
    const descHash = hashDescription(job.description);
    const hashMatch = db.select()
      .from(jobs)
      .where(eq(jobs.descriptionHash, descHash))
      .get();

    if (hashMatch) {
      return { isNew: false, existingJobId: hashMatch.id, action: 'merge' };
    }
  }

  return { isNew: true, action: 'insert' };
}
