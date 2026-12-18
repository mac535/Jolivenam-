import { SourceAdapter, DiscoveredJob, ScanResult } from './adapter.js';
import { scrapeJobsFromUrl } from './url-scraper.js';

/**
 * Company Careers adapter.
 * Scrapes configured company career URLs (if any are added in source config).
 */
export class CompanyCareerAdapter implements SourceAdapter {
  name = 'Company Careers';
  type = 'company_career';

  isConfigured(): boolean {
    return true;
  }

  getLimitations(): string[] {
    return [
      'Scrapes company career URLs configured in source settings or via the Dashboard Quick Check URL input.',
      'JavaScript-only career portals may require pasting the job description directly.',
    ];
  }

  async discover(searchConfig?: any): Promise<ScanResult> {
    const urls: string[] = Array.isArray(searchConfig?.urls)
      ? searchConfig.urls
      : typeof searchConfig?.url === 'string' && searchConfig.url.trim()
        ? [searchConfig.url.trim()]
        : [];

    if (urls.length === 0) {
      return { jobs: [], errors: [], totalFound: 0 };
    }

    const jobs: DiscoveredJob[] = [];
    const errors: string[] = [];

    for (const url of urls) {
      try {
        const scraped = await scrapeJobsFromUrl(url);
        jobs.push(...scraped);
      } catch (err: any) {
        errors.push(`Company Career (${url}): ${err.message}`);
      }
    }

    return { jobs, errors, totalFound: jobs.length };
  }
}
