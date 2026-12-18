import { DiscoveredJob } from './adapter.js';
import { fetchLinkedInJobDescription } from './linkedin.js';
import { logger } from '../../utils/logger.js';

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h\d|div|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractCompanyFromUrl(rawUrl: string): string {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./, '');
    const parts = host.split('.');
    const name = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return 'Company';
  }
}

function collectJobPostingsFromJsonLd(node: any, out: any[]): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectJobPostingsFromJsonLd(item, out);
    return;
  }
  const typeVal = node['@type'];
  const isJob = typeVal === 'JobPosting' || (Array.isArray(typeVal) && typeVal.includes('JobPosting'));
  if (isJob) {
    out.push(node);
    return;
  }
  if (node['@graph']) {
    collectJobPostingsFromJsonLd(node['@graph'], out);
  }
}

function mapJsonLdToJob(jp: any, pageUrl: string): DiscoveredJob | null {
  const title = (jp.title || jp.name || '').toString().trim();
  if (!title) return null;

  const company =
    (typeof jp.hiringOrganization === 'string'
      ? jp.hiringOrganization
      : jp.hiringOrganization?.name) || extractCompanyFromUrl(pageUrl);

  const addr = jp.jobLocation?.address || (Array.isArray(jp.jobLocation) ? jp.jobLocation[0]?.address : undefined);
  const locationParts = [addr?.addressLocality, addr?.addressRegion, addr?.addressCountry].filter(Boolean);
  const location = locationParts.length > 0 ? locationParts.join(', ') : undefined;

  const description = jp.description ? stripHtml(String(jp.description)).slice(0, 12000) : undefined;
  const empTypeRaw = String(jp.employmentType || '').toLowerCase();
  const employmentType: DiscoveredJob['employmentType'] = empTypeRaw.includes('intern')
    ? 'internship'
    : empTypeRaw.includes('contract')
      ? 'contract'
      : 'fulltime';

  return {
    title,
    company: String(company).trim(),
    location,
    workArrangement: jp.jobLocationType === 'TELECOMMUTE' ? 'remote' : 'onsite',
    employmentType,
    isInternship: employmentType === 'internship',
    description,
    applicationUrl: jp.url || pageUrl,
    applicationUrlType: 'official',
    postedDate: jp.datePosted ? String(jp.datePosted).slice(0, 10) : undefined,
    applicationDeadline: jp.validThrough ? String(jp.validThrough).slice(0, 10) : undefined,
    fresherEligible: /intern|fresher|junior|graduate|entry|trainee|associate/i.test(`${title} ${description || ''}`),
    sourceType: 'custom_url',
    sourceUrl: pageUrl,
    sourceName: `${String(company).trim()} Careers`,
  };
}

/**
 * Scrapes one or more job postings from any career/job URL (Deloitte, LinkedIn, Greenhouse, Lever, etc.).
 */
export async function scrapeJobsFromUrl(rawUrl: string): Promise<DiscoveredJob[]> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL. Please enter a full URL starting with https://');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }

  const cleanUrl = parsedUrl.toString();
  logger.info(`Scraping jobs from custom URL: ${cleanUrl}`);

  // Special handling for LinkedIn job view URLs
  if (parsedUrl.hostname.includes('linkedin.com') && cleanUrl.includes('/jobs/view/')) {
    const desc = await fetchLinkedInJobDescription(cleanUrl);
    if (desc && desc !== '__RATE_LIMITED__') {
      const slug = parsedUrl.pathname.split('/jobs/view/')[1]?.split('/')[0] || 'LinkedIn Job';
      const cleanTitle = slug.replace(/-\d+$/, '').replace(/-/g, ' ').trim();
      return [{
        title: cleanTitle ? cleanTitle.replace(/\b\w/g, c => c.toUpperCase()) : 'LinkedIn Job',
        company: 'LinkedIn Listing',
        description: desc,
        applicationUrl: cleanUrl,
        applicationUrlType: 'third_party',
        fresherEligible: /intern|fresher|junior|graduate|entry|associate/i.test(`${cleanTitle} ${desc}`),
        sourceType: 'linkedin',
        sourceUrl: cleanUrl,
        sourceName: 'LinkedIn Jobs',
      }];
    }
  }

  const response = await fetch(cleanUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch URL (HTTP ${response.status}). The site may require login or block automated requests.`);
  }

  const html = await response.text();

  // 1. Try JSON-LD JobPosting extraction (used by Deloitte, Workday, Greenhouse, Lever, etc.)
  const jsonLdMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const jsonLdPostings: any[] = [];
  for (const m of jsonLdMatches) {
    try {
      const parsed = JSON.parse(m[1].trim());
      collectJobPostingsFromJsonLd(parsed, jsonLdPostings);
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  if (jsonLdPostings.length > 0) {
    const mapped = jsonLdPostings
      .map(jp => mapJsonLdToJob(jp, cleanUrl))
      .filter((j): j is DiscoveredJob => j !== null);
    if (mapped.length > 0) {
      return mapped;
    }
  }

  // 2. Fallback: extract title + cleaned page body text for single job/career page
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = (h1Match ? stripHtml(h1Match[1]) : '') || (titleTagMatch ? stripHtml(titleTagMatch[1]) : '');
  const title = rawTitle.split('|')[0].split(' - ')[0].trim() || `Role at ${extractCompanyFromUrl(cleanUrl)}`;

  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) || html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const bodyText = stripHtml(mainMatch ? mainMatch[1] : html).slice(0, 12000);

  if (bodyText.length < 100) {
    throw new Error('Could not extract job details from this page (it may be rendered purely via JavaScript or require login). Try pasting the job description text directly in the "Paste Job" tab.');
  }

  const company = extractCompanyFromUrl(cleanUrl);
  return [{
    title,
    company,
    description: bodyText,
    applicationUrl: cleanUrl,
    applicationUrlType: 'official',
    fresherEligible: /intern|fresher|junior|graduate|entry|trainee|associate/i.test(`${title} ${bodyText}`),
    sourceType: 'custom_url',
    sourceUrl: cleanUrl,
    sourceName: `${company} Careers`,
  }];
}
