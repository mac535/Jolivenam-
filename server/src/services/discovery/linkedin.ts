import { SourceAdapter, DiscoveredJob, ScanResult } from './adapter.js';
import { logger } from '../../utils/logger.js';

/**
 * LinkedIn Jobs adapter.
 * Uses LinkedIn's publicly accessible job search pages.
 * 
 * IMPORTANT: This adapter does NOT bypass authentication, CAPTCHAs, 
 * or access restrictions. It uses LinkedIn's guest-accessible job search
 * which is publicly available without login.
 */
export class LinkedInAdapter implements SourceAdapter {
  name = 'LinkedIn Jobs';
  type = 'linkedin';

  private searchQueries = [
    { keywords: 'data analyst fresher intern 2027', location: 'India' },
    { keywords: 'software engineer intern fresher 2027', location: 'India' },
    { keywords: 'QA engineer software tester fresher', location: 'India' },
    { keywords: 'technical project coordinator IT fresher', location: 'India' },
    { keywords: 'graduate engineer trainee IT 2027', location: 'India' },
    { keywords: 'business analyst IT fresher', location: 'India' },
  ];

  isConfigured(): boolean {
    return true; // Uses public guest job search
  }

  getLimitations(): string[] {
    return [
      'LinkedIn: Uses guest-accessible job search only (no login required)',
      'Limited to publicly visible job listings',
      'Rate limited to avoid triggering access restrictions',
      'Cannot access recruiter posts or private job listings',
      'Full job descriptions may require visiting the original posting',
      'LinkedIn may block requests if rate limits are exceeded',
    ];
  }

  async discover(searchConfig?: any): Promise<ScanResult> {
    const jobs: DiscoveredJob[] = [];
    const errors: string[] = [];
    const queries = searchConfig?.queries || this.searchQueries;
    const maxQueries = searchConfig?.maxQueries || 4;

    for (let i = 0; i < Math.min(queries.length, maxQueries); i++) {
      try {
        const query = queries[i];
        logger.info(`LinkedIn: Searching for "${query.keywords}" in ${query.location}`);

        // LinkedIn's guest job search API
        const url = new URL('https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search');
        url.searchParams.set('keywords', query.keywords);
        url.searchParams.set('location', query.location || 'India');
        url.searchParams.set('f_TPR', 'r604800'); // Last 7 days
        url.searchParams.set('f_E', '1,2'); // Entry level, internship
        url.searchParams.set('start', '0');

        const response = await fetch(url.toString(), {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'text/html',
          },
        });

        if (!response.ok) {
          if (response.status === 429) {
            errors.push('LinkedIn: Rate limited. Will retry later.');
            break;
          }
          if (response.status === 403) {
            errors.push('LinkedIn: Access restricted. Guest job search may be temporarily blocked.');
            break;
          }
          errors.push(`LinkedIn: HTTP ${response.status} for "${query.keywords}"`);
          continue;
        }

        const html = await response.text();
        const parsed = this.parseJobCards(html);

        // Fetch full descriptions for up to 5 newly found cards per query to avoid LinkedIn 429 on shared IPs
        let stopDescFetch = false;
        for (let j = 0; j < parsed.length; j++) {
          const item = parsed[j];
          if (item.applicationUrl && !item.description) {
            if (!stopDescFetch && j < 4) {
              const desc = await fetchLinkedInJobDescription(item.applicationUrl);
              if (desc === '__RATE_LIMITED__') {
                stopDescFetch = true;
              } else if (desc) {
                item.description = desc;
              }
              await new Promise(resolve => setTimeout(resolve, 850));
            }
            if (!item.description) {
              item.description = `${item.title} at ${item.company}${item.location ? ` (${item.location})` : ''}.`;
            }
          }
        }

        jobs.push(...parsed);

        // Respect rate limits with longer delay
        await new Promise(resolve => setTimeout(resolve, 2500));
      } catch (err: any) {
        errors.push(`LinkedIn error: ${err.message}`);
      }
    }

    return { jobs, errors, totalFound: jobs.length };
  }

  private parseJobCards(html: string): DiscoveredJob[] {
    const jobs: DiscoveredJob[] = [];

    // LinkedIn job cards have structured HTML even in guest view
    const cardPattern = /<li[^>]*>[\s\S]*?<\/li>/gi;
    const cards = html.match(cardPattern) || [];

    for (const card of cards) {
      try {
        const job = this.parseCard(card);
        if (job) jobs.push(job);
      } catch {
        // Skip malformed cards
      }
    }

    return jobs;
  }

  private parseCard(card: string): DiscoveredJob | null {
    // Extract title
    const titleMatch = card.match(/class="[^"]*base-search-card__title[^"]*"[^>]*>([^<]+)</);
    if (!titleMatch) return null;
    const title = titleMatch[1].trim();

    // Extract company
    const companyMatch = card.match(/class="[^"]*base-search-card__subtitle[^"]*"[^>]*>[\s\S]*?<a[^>]*>([^<]+)</);
    const company = companyMatch ? companyMatch[1].trim() : 'Unknown Company';

    // Extract location
    const locationMatch = card.match(/class="[^"]*job-search-card__location[^"]*"[^>]*>([^<]+)</);
    const location = locationMatch ? locationMatch[1].trim() : undefined;

    // Extract link (supports www.linkedin.com, in.linkedin.com, etc., or data-entity-urn fallback)
    const linkMatch = card.match(/href="(https?:\/\/(?:[a-z]+\.)?linkedin\.com\/jobs\/view\/[^"?\s]+)/i);
    const urnMatch = card.match(/data-entity-urn="urn:li:jobPosting:(\d+)"/i);
    const jobUrl = linkMatch
      ? linkMatch[1]
      : urnMatch
        ? `https://www.linkedin.com/jobs/view/${urnMatch[1]}`
        : undefined;

    // Extract date
    const dateMatch = card.match(/datetime="([^"]+)"/);
    const postedDate = dateMatch ? dateMatch[1] : undefined;

    if (!title || title.length < 3) return null;

    const employmentType = this.detectEmploymentType(title);

    return {
      title,
      company,
      location,
      workArrangement: this.detectWorkArrangement(title, location || ''),
      employmentType,
      isInternship: employmentType === 'internship',
      applicationUrl: jobUrl,
      applicationUrlType: 'third_party',
      postedDate,
      fresherEligible: this.isFresherRelevant(title),
      sourceType: 'linkedin',
      sourceUrl: jobUrl,
      sourceName: 'LinkedIn Jobs',
    };
  }

  private detectEmploymentType(title: string): DiscoveredJob['employmentType'] {
    const t = title.toLowerCase();
    if (t.includes('intern')) return 'internship';
    if (t.includes('trainee')) return 'graduate_trainee';
    if (t.includes('contract')) return 'contract';
    return 'fulltime';
  }

  private detectWorkArrangement(title: string, location: string): DiscoveredJob['workArrangement'] {
    const text = `${title} ${location}`.toLowerCase();
    if (text.includes('remote')) return 'remote';
    if (text.includes('hybrid')) return 'hybrid';
    return 'onsite';
  }

  private isFresherRelevant(title: string): boolean {
    const t = title.toLowerCase();
    return ['fresher', 'junior', 'entry', 'intern', 'graduate', 'trainee', 'associate'].some(k => t.includes(k));
  }
}

export async function fetchLinkedInJobDescription(jobUrl: string): Promise<string | undefined> {
  const idMatch = jobUrl.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/) || jobUrl.match(/currentJobId=(\d+)/);
  if (!idMatch) return undefined;

  try {
    const res = await fetch(`https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${idMatch[1]}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'text/html',
      },
    });
    if (res.status === 429) return '__RATE_LIMITED__';
    if (!res.ok) return undefined;
    const html = await res.text();
    const descMatch = html.match(/class="[^"]*show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/i)
      || html.match(/class="[^"]*description__text[^"]*"[^>]*>([\s\S]*?)<\/section>/i);
    if (!descMatch) return undefined;
    return descMatch[1]
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|li|h\d|div)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, 8000);
  } catch {
    return undefined;
  }
}
