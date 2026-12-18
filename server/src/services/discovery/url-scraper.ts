import { DiscoveredJob } from './adapter.js';
import { fetchLinkedInJobDescription } from './linkedin.js';
import { logger } from '../../utils/logger.js';

const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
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

function extractSinglePageJob(html: string, pageUrl: string, fallbackTitle?: string): DiscoveredJob | null {
  // 1. Try JSON-LD JobPosting
  const jsonLdMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const jsonLdPostings: any[] = [];
  for (const m of jsonLdMatches) {
    try {
      collectJobPostingsFromJsonLd(JSON.parse(m[1].trim()), jsonLdPostings);
    } catch {
      // Ignore malformed JSON-LD
    }
  }
  if (jsonLdPostings.length > 0) {
    const mapped = mapJsonLdToJob(jsonLdPostings[0], pageUrl);
    if (mapped) return mapped;
  }

  // 2. Fallback to H1/title + main body text
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = (h1Match ? stripHtml(h1Match[1]) : '') || fallbackTitle || (titleTagMatch ? stripHtml(titleTagMatch[1]) : '');
  const title = rawTitle.split('|')[0].split(' - ')[0].trim();
  if (!title || title.length < 3) return null;

  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) || html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const bodyText = stripHtml(mainMatch ? mainMatch[1] : html).slice(0, 12000);
  if (bodyText.length < 100) return null;

  const company = extractCompanyFromUrl(pageUrl);
  return {
    title,
    company,
    description: bodyText,
    applicationUrl: pageUrl,
    applicationUrlType: 'official',
    fresherEligible: /intern|fresher|junior|graduate|entry|trainee|associate/i.test(`${title} ${bodyText}`),
    sourceType: 'custom_url',
    sourceUrl: pageUrl,
    sourceName: `${company} Careers`,
  };
}

function extractCandidateJobLinks(html: string, baseUrl: string): Array<{ url: string; text: string }> {
  const base = new URL(baseUrl);
  const linkRegex = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const seen = new Set<string>();
  const candidates: Array<{ url: string; text: string }> = [];

  const ignorePathRegex = /\/(login|signin|signup|register|privacy|terms|about|contact|faq|blog|pricing|cookie|auth|logout|settings|profile)\b/i;
  const jobUrlRegex = /\/(job|jobs|career|careers|position|positions|opening|openings|vacancy|vacancies|role|roles|apply|requisition)\b/i;
  const roleTextRegex = /\b(engineer|developer|analyst|qa|tester|sdet|coordinator|intern|trainee|associate|architect|manager|specialist|consultant|scientist)\b/i;

  for (const match of html.matchAll(linkRegex)) {
    const rawHref = match[1].trim();
    if (!rawHref || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || rawHref.startsWith('javascript:')) continue;

    let resolved: URL;
    try {
      resolved = new URL(rawHref, base);
    } catch {
      continue;
    }
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;
    resolved.hash = '';
    const cleanHref = resolved.toString();
    if (cleanHref === baseUrl || cleanHref === `${baseUrl}/` || seen.has(cleanHref)) continue;
    if (ignorePathRegex.test(resolved.pathname)) continue;

    const anchorText = stripHtml(match[2]).replace(/\s+/g, ' ').trim();
    const pathLooksLikeJob = jobUrlRegex.test(resolved.pathname) && resolved.pathname.split('/').filter(Boolean).length >= 2;
    const textLooksLikeRole = anchorText.length >= 4 && anchorText.length <= 120 && roleTextRegex.test(anchorText);

    if (pathLooksLikeJob || (resolved.hostname === base.hostname && textLooksLikeRole)) {
      seen.add(cleanHref);
      candidates.push({ url: cleanHref, text: anchorText });
    }
  }

  return candidates;
}

/**
 * Scrapes one or more job postings from any career/job URL (Deloitte, Jobdexo, LinkedIn, Greenhouse, Lever, etc.).
 * If the URL is a career/listing index page with multiple job links, crawls up to 10 individual job pages.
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

  // Special handling for single LinkedIn job view URLs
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

  const response = await fetch(cleanUrl, { headers: FETCH_HEADERS, redirect: 'follow' });
  if (!response.ok) {
    throw new Error(`Failed to fetch URL (HTTP ${response.status}). The site may require login or block automated requests.`);
  }

  const html = await response.text();

  // 1. Check for multiple JSON-LD JobPostings embedded directly on the page
  const jsonLdMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const jsonLdPostings: any[] = [];
  for (const m of jsonLdMatches) {
    try {
      collectJobPostingsFromJsonLd(JSON.parse(m[1].trim()), jsonLdPostings);
    } catch {
      // Ignore malformed JSON-LD
    }
  }
  if (jsonLdPostings.length > 0) {
    const mapped = jsonLdPostings
      .map(jp => mapJsonLdToJob(jp, cleanUrl))
      .filter((j): j is DiscoveredJob => j !== null);
    if (mapped.length > 0) return mapped;
  }

  // 2. Check if this is a career index / listing page with multiple job links
  const jobLinks = extractCandidateJobLinks(html, cleanUrl);
  if (jobLinks.length >= 2) {
    logger.info(`Found ${jobLinks.length} candidate job links on ${cleanUrl}; crawling up to 10...`);
    const crawledJobs: DiscoveredJob[] = [];
    const batch = jobLinks.slice(0, 10);

    for (const link of batch) {
      try {
        const subRes = await fetch(link.url, { headers: FETCH_HEADERS, redirect: 'follow' });
        if (!subRes.ok) continue;
        const subHtml = await subRes.text();
        const job = extractSinglePageJob(subHtml, link.url, link.text);
        if (job) crawledJobs.push(job);
      } catch {
        // Skip unreachable sub-links
      }
    }

    if (crawledJobs.length > 0) {
      return crawledJobs;
    }
  }

  // 3. Fallback: single job page extraction
  const singleJob = extractSinglePageJob(html, cleanUrl);
  if (!singleJob) {
    throw new Error('Could not extract job postings from this page (it may load jobs dynamically via JavaScript or require login). Try pasting a direct job link or pasting the JD in "Paste Job & Edit Tips".');
  }

  return [singleJob];
}
