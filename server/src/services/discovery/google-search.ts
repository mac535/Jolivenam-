import { SourceAdapter, DiscoveredJob, ScanResult } from './adapter.js';
import { config } from '../../utils/config.js';
import { logger } from '../../utils/logger.js';

/**
 * Google Custom Search adapter.
 * Uses Google's Custom Search JSON API to discover jobs from across the web.
 * Requires GOOGLE_SEARCH_API_KEY and GOOGLE_SEARCH_ENGINE_ID in .env
 */
export class GoogleSearchAdapter implements SourceAdapter {
  name = 'Google Search';
  type = 'google';

  private searchQueries = [
    'software developer fresher jobs India 2026',
    'software engineer internship India 2026',
    'full stack developer entry level India',
    'web developer internship 2026',
    'data engineer fresher India',
    'AI ML engineer fresher India',
    'cloud engineer entry level India',
    'DevOps engineer fresher India',
    'graduate engineer trainee IT India 2026',
    'off campus hiring software fresher India',
    'paid technical internship India',
    'backend developer fresher India',
    'frontend developer internship India',
    'entry level software developer remote India',
  ];

  isConfigured(): boolean {
    return !!(config.googleSearchApiKey && config.googleSearchEngineId);
  }

  getLimitations(): string[] {
    const limitations: string[] = [];
    if (!config.googleSearchApiKey) limitations.push('GOOGLE_SEARCH_API_KEY not set');
    if (!config.googleSearchEngineId) limitations.push('GOOGLE_SEARCH_ENGINE_ID not set');
    limitations.push('Google Custom Search API: 100 free queries/day, then $5/1000 queries');
    limitations.push('Results may include aggregator pages rather than direct listings');
    return limitations;
  }

  async discover(searchConfig?: any): Promise<ScanResult> {
    if (!this.isConfigured()) {
      return {
        jobs: [],
        errors: ['Google Search API not configured. Set GOOGLE_SEARCH_API_KEY and GOOGLE_SEARCH_ENGINE_ID in .env'],
        totalFound: 0,
      };
    }

    const jobs: DiscoveredJob[] = [];
    const errors: string[] = [];
    const queries = searchConfig?.queries || this.searchQueries;
    const maxQueries = searchConfig?.maxQueries || 5; // Limit to conserve API quota

    for (let i = 0; i < Math.min(queries.length, maxQueries); i++) {
      try {
        const query = queries[i];
        logger.info(`Google Search: "${query}"`);

        const url = new URL('https://www.googleapis.com/customsearch/v1');
        url.searchParams.set('key', config.googleSearchApiKey);
        url.searchParams.set('cx', config.googleSearchEngineId);
        url.searchParams.set('q', query);
        url.searchParams.set('num', '10');
        url.searchParams.set('dateRestrict', 'd30'); // Last 30 days

        const response = await fetch(url.toString());

        if (!response.ok) {
          const errorText = await response.text();
          if (response.status === 429) {
            errors.push('Google Search API quota exceeded');
            break;
          }
          errors.push(`Google Search API error: ${response.status} - ${errorText.slice(0, 200)}`);
          continue;
        }

        const data = await response.json();
        const items = data.items || [];

        for (const item of items) {
          const job = this.parseSearchResult(item, query);
          if (job) {
            jobs.push(job);
          }
        }

        // Rate limit: wait between requests
        await new Promise(resolve => setTimeout(resolve, 500));
      } catch (err: any) {
        errors.push(`Google Search error: ${err.message}`);
      }
    }

    return { jobs, errors, totalFound: jobs.length };
  }

  private parseSearchResult(item: any, query: string): DiscoveredJob | null {
    const title = item.title || '';
    const snippet = item.snippet || '';
    const url = item.link || '';

    // Skip non-job URLs
    if (this.isIrrelevantUrl(url)) return null;

    // Try to extract company name from the URL or title
    const company = this.extractCompany(title, url, snippet);

    // Try to determine if this is a job listing
    const lowerTitle = title.toLowerCase();
    const lowerSnippet = snippet.toLowerCase();
    const jobIndicators = ['hiring', 'job', 'career', 'opening', 'vacancy', 'internship', 'apply', 'recruit', 'position', 'engineer', 'developer', 'trainee'];
    const isLikelyJob = jobIndicators.some(ind => lowerTitle.includes(ind) || lowerSnippet.includes(ind));

    if (!isLikelyJob) return null;

    // Detect employment type
    const employmentType = this.detectEmploymentType(title, snippet);
    const isInternship = employmentType === 'internship';

    // Detect location and work arrangement
    const { location, workArrangement } = this.detectLocation(title, snippet);

    return {
      title: this.cleanTitle(title),
      company: company || 'Unknown Company',
      location,
      workArrangement,
      employmentType,
      isInternship,
      description: snippet,
      applicationUrl: url,
      applicationUrlType: this.classifyUrl(url),
      fresherEligible: this.isFresherRelevant(title, snippet),
      sourceType: 'google',
      sourceUrl: url,
      sourceName: 'Google Search',
      postedDate: item.pagemap?.metatags?.[0]?.['article:published_time'] || undefined,
    };
  }

  private isIrrelevantUrl(url: string): boolean {
    const skipDomains = ['youtube.com', 'facebook.com', 'twitter.com', 'instagram.com', 'pinterest.com', 'reddit.com', 'quora.com', 'wikipedia.org'];
    return skipDomains.some(d => url.includes(d));
  }

  private extractCompany(title: string, url: string, snippet: string): string {
    // Try to extract from URL (e.g., careers.google.com → Google)
    try {
      const hostname = new URL(url).hostname;
      const parts = hostname.replace('www.', '').replace('careers.', '').replace('jobs.', '').split('.');
      if (parts.length >= 2 && !['com', 'org', 'net', 'in', 'co'].includes(parts[0])) {
        return parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
      }
    } catch {}

    // Try to extract "at Company" or "- Company" from title
    const atMatch = title.match(/(?:at|@)\s+(.+?)(?:\s*[-|]|$)/i);
    if (atMatch) return atMatch[1].trim();

    const dashMatch = title.match(/[-|]\s*(.+?)(?:\s*[-|]|$)/);
    if (dashMatch) return dashMatch[1].trim();

    return '';
  }

  private detectEmploymentType(title: string, snippet: string): DiscoveredJob['employmentType'] {
    const text = `${title} ${snippet}`.toLowerCase();
    if (text.includes('internship') || text.includes('intern ')) return 'internship';
    if (text.includes('graduate trainee') || text.includes('get ') || text.includes('management trainee')) return 'graduate_trainee';
    if (text.includes('contract') || text.includes('freelance')) return 'contract';
    if (text.includes('part-time') || text.includes('part time')) return 'parttime';
    if (text.includes('apprentice')) return 'apprenticeship';
    return 'fulltime';
  }

  private detectLocation(title: string, snippet: string): { location?: string; workArrangement?: DiscoveredJob['workArrangement'] } {
    const text = `${title} ${snippet}`.toLowerCase();
    let workArrangement: DiscoveredJob['workArrangement'] = 'unknown';

    if (text.includes('remote') || text.includes('work from home') || text.includes('wfh')) {
      workArrangement = 'remote';
    } else if (text.includes('hybrid')) {
      workArrangement = 'hybrid';
    }

    // Try to extract location
    const cities = ['bangalore', 'bengaluru', 'mumbai', 'delhi', 'hyderabad', 'chennai', 'pune', 'kolkata', 'noida', 'gurgaon', 'gurugram', 'kochi', 'thiruvananthapuram', 'trivandrum'];
    const found = cities.find(city => text.includes(city));

    return {
      location: found ? found.charAt(0).toUpperCase() + found.slice(1) + ', India' : undefined,
      workArrangement,
    };
  }

  private classifyUrl(url: string): DiscoveredJob['applicationUrlType'] {
    const atsIndicators = ['greenhouse.io', 'lever.co', 'workday.com', 'icims.com', 'taleo', 'smartrecruiters', 'bamboohr'];
    const thirdParty = ['linkedin.com', 'indeed.com', 'naukri.com', 'glassdoor', 'monster.com', 'internshala.com'];

    if (atsIndicators.some(a => url.includes(a))) return 'ats';
    if (thirdParty.some(t => url.includes(t))) return 'third_party';
    if (url.includes('career') || url.includes('jobs.')) return 'official';
    return 'unknown';
  }

  private isFresherRelevant(title: string, snippet: string): boolean {
    const text = `${title} ${snippet}`.toLowerCase();
    return ['fresher', 'entry level', 'entry-level', 'junior', 'graduate', 'intern', '0-1 year', '0-2 year', 'new grad', 'campus'].some(t => text.includes(t));
  }

  private cleanTitle(title: string): string {
    // Remove site names and trailing noise
    return title
      .replace(/\s*[-|–—]\s*(LinkedIn|Indeed|Glassdoor|Naukri|Monster).*$/i, '')
      .replace(/\s*\|.*$/, '')
      .trim();
  }
}
