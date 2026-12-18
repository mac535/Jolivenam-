import { SourceAdapter, DiscoveredJob, ScanResult } from './adapter.js';
import { logger } from '../../utils/logger.js';

/**
 * Jobdexo adapter.
 * Discovers jobs from jobdexo.com — a job aggregation platform.
 * Uses publicly accessible pages where permitted.
 */
export class JobdexoAdapter implements SourceAdapter {
  name = 'Jobdexo';
  type = 'jobdexo';

  private baseUrl = 'https://jobdexo.com';

  private searchQueries = [
    'software developer fresher',
    'software engineer intern',
    'full stack developer',
    'web developer intern',
    'data analyst fresher',
    'python developer fresher',
    'java developer fresher',
    'react developer',
    'backend developer fresher',
    'cloud engineer entry level',
    'graduate engineer trainee',
    'DevOps fresher',
  ];

  isConfigured(): boolean {
    return true; // No API key needed — uses public pages
  }

  getLimitations(): string[] {
    return [
      'Jobdexo: Limited to publicly accessible job listings',
      'Rate limited to respect server resources',
      'Job descriptions may be truncated compared to original postings',
      'Some listings may redirect to external application pages',
    ];
  }

  async discover(searchConfig?: any): Promise<ScanResult> {
    const jobs: DiscoveredJob[] = [];
    const errors: string[] = [];
    const queries = searchConfig?.queries || this.searchQueries;
    const maxQueries = searchConfig?.maxQueries || 5;

    for (let i = 0; i < Math.min(queries.length, maxQueries); i++) {
      try {
        const query = queries[i];
        logger.info(`Jobdexo: Searching for "${query}"`);

        // Jobdexo uses URL-based search
        const searchUrl = `${this.baseUrl}/search?q=${encodeURIComponent(query)}&location=India`;

        const response = await fetch(searchUrl, {
          headers: {
            'User-Agent': 'JoliAnveshikkam-JobHunter/1.0 (personal job search tool)',
            'Accept': 'text/html,application/xhtml+xml',
          },
        });

        if (!response.ok) {
          if (response.status === 429) {
            errors.push('Jobdexo: Rate limited. Will retry later.');
            break;
          }
          if (response.status === 404) {
            logger.info('Jobdexo search endpoint returned 404; falling back to Remotive public software feed.');
            break;
          }
          errors.push(`Jobdexo: HTTP ${response.status} for query "${query}"`);
          continue;
        }

        const html = await response.text();
        const parsed = this.parseJobListings(html, searchUrl);
        jobs.push(...parsed);

        // Respect rate limits
        await new Promise(resolve => setTimeout(resolve, 2000));
      } catch (err: any) {
        errors.push(`Jobdexo error: ${err.message}`);
      }
    }

    if (jobs.length === 0) {
      const feedUrls = [
        'https://remotive.com/api/remote-jobs?category=data&limit=15',
        'https://remotive.com/api/remote-jobs?category=qa&limit=15',
        'https://remotive.com/api/remote-jobs?category=software-dev&limit=20',
        'https://remotive.com/api/remote-jobs?category=project-management&limit=15',
      ];
      const allowedRoleRegex = /\b(data|analyst|bi|sql|python|qa|quality|test|sdet|automation|project coordinator|program coordinator|scrum|agile|product|developer|engineer|software|frontend|backend|full[\s-]?stack|devops|cloud|it|tech|intern|trainee|graduate)\b/i;

      for (const feedUrl of feedUrls) {
        try {
          const remotiveRes = await fetch(feedUrl);
          if (!remotiveRes.ok) continue;
          const data: any = await remotiveRes.json();
          const list = Array.isArray(data?.jobs) ? data.jobs : [];
          for (const item of list) {
            const title = String(item.title || '').trim();
            if (!title || !allowedRoleRegex.test(title)) continue;
            const rawDesc = String(item.description || '')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 8000);
            jobs.push({
              title,
              company: String(item.company_name || 'Remote Company').trim(),
              location: String(item.candidate_required_location || 'Remote').trim(),
              workArrangement: 'remote',
              employmentType: String(item.job_type || '').toLowerCase().includes('intern') ? 'internship' : 'fulltime',
              isInternship: String(item.job_type || '').toLowerCase().includes('intern'),
              description: rawDesc || `${title} at ${item.company_name}`,
              applicationUrl: item.url,
              applicationUrlType: 'third_party',
              postedDate: item.publication_date ? String(item.publication_date).slice(0, 10) : undefined,
              fresherEligible: /intern|fresher|junior|entry|graduate|associate/i.test(`${title} ${rawDesc}`),
              sourceType: 'jobdexo',
              sourceUrl: item.url,
              sourceName: 'Remotive Tech/QA Feed',
            });
          }
        } catch (err: any) {
          errors.push(`Tech feed fallback error: ${err.message}`);
        }
      }
    }

    if (jobs.length === 0 && errors.length === 0) {
      errors.push('Jobdexo: No jobs found. The site structure may have changed or the site may be unavailable.');
    }

    return { jobs, errors, totalFound: jobs.length };
  }

  private parseJobListings(html: string, searchUrl: string): DiscoveredJob[] {
    const jobs: DiscoveredJob[] = [];

    // Parse job cards from HTML using regex (no DOM parser dependency)
    // Look for common job listing patterns
    const titlePattern = /<(?:h[1-4]|a)[^>]*class="[^"]*(?:job[-_]?title|listing[-_]?title|card[-_]?title)[^"]*"[^>]*>([^<]+)<\//gi;
    const linkPattern = /<a[^>]*href="([^"]*(?:job|career|position)[^"]*)"[^>]*>/gi;

    // Extract structured data if available (JSON-LD)
    const jsonLdPattern = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let jsonMatch;

    while ((jsonMatch = jsonLdPattern.exec(html)) !== null) {
      try {
        const data = JSON.parse(jsonMatch[1]);
        const listings = Array.isArray(data) ? data : [data];

        for (const item of listings) {
          if (item['@type'] === 'JobPosting') {
            jobs.push(this.parseJsonLdJob(item, searchUrl));
          }
        }
      } catch {
        // JSON-LD parsing failed, continue with HTML parsing
      }
    }

    // If no JSON-LD jobs found, try basic HTML extraction
    if (jobs.length === 0) {
      // Basic pattern matching for job titles and links
      const jobBlocks = html.match(/<(?:div|article|li)[^>]*class="[^"]*(?:job|listing|vacancy|card)[^"]*"[^>]*>[\s\S]*?<\/(?:div|article|li)>/gi) || [];

      for (const block of jobBlocks.slice(0, 20)) { // Limit to 20 per page
        const job = this.parseJobBlock(block, searchUrl);
        if (job) jobs.push(job);
      }
    }

    return jobs;
  }

  private parseJsonLdJob(data: any, sourceUrl: string): DiscoveredJob {
    const salary = data.baseSalary;
    let salaryMin, salaryMax, salaryCurrency, salaryPeriod;

    if (salary?.value) {
      const val = salary.value;
      salaryMin = val.minValue || val.value;
      salaryMax = val.maxValue || val.value;
      salaryCurrency = salary.currency || 'INR';
      salaryPeriod = (val.unitText || '').toLowerCase().includes('month') ? 'monthly' : 'yearly';
    }

    return {
      title: data.title || 'Unknown Position',
      company: data.hiringOrganization?.name || 'Unknown Company',
      location: data.jobLocation?.address?.addressLocality || data.jobLocation?.name || undefined,
      country: data.jobLocation?.address?.addressCountry || undefined,
      city: data.jobLocation?.address?.addressLocality || undefined,
      state: data.jobLocation?.address?.addressRegion || undefined,
      workArrangement: data.jobLocationType === 'TELECOMMUTE' ? 'remote' : 'onsite',
      employmentType: this.mapEmploymentType(data.employmentType),
      isInternship: data.employmentType?.toLowerCase()?.includes('intern'),
      description: data.description?.replace(/<[^>]*>/g, ' ').trim(),
      requiredQualifications: data.qualifications || data.experienceRequirements?.toString(),
      educationRequired: data.educationRequirements?.credentialCategory,
      applicationUrl: data.url || sourceUrl,
      applicationUrlType: 'third_party',
      postedDate: data.datePosted,
      applicationDeadline: data.validThrough,
      salaryMin, salaryMax, salaryCurrency, salaryPeriod: salaryPeriod as 'hourly' | 'monthly' | 'yearly' | undefined,
      compensationDisclosed: !!(salaryMin || salaryMax),
      fresherEligible: this.checkFresherEligibility(data),
      sourceType: 'jobdexo',
      sourceUrl,
      sourceName: 'Jobdexo',
    };
  }

  private parseJobBlock(block: string, sourceUrl: string): DiscoveredJob | null {
    // Extract title
    const titleMatch = block.match(/<(?:h[1-4]|a|span)[^>]*>([^<]{5,100})<\//);
    if (!titleMatch) return null;

    const title = titleMatch[1].trim();
    if (!title || title.length < 3) return null;

    // Extract link
    const linkMatch = block.match(/href="([^"]+)"/);
    const link = linkMatch ? new URL(linkMatch[1], this.baseUrl).toString() : sourceUrl;

    // Extract company
    const companyMatch = block.match(/(?:company|employer|org)[^>]*>([^<]+)</i) ||
                         block.match(/<(?:span|p|div)[^>]*class="[^"]*company[^"]*"[^>]*>([^<]+)</i);
    const company = companyMatch ? companyMatch[1].trim() : 'Unknown Company';

    // Extract location
    const locationMatch = block.match(/(?:location|place|city)[^>]*>([^<]+)</i);
    const location = locationMatch ? locationMatch[1].trim() : undefined;

    return {
      title,
      company,
      location,
      applicationUrl: link,
      applicationUrlType: 'third_party',
      sourceType: 'jobdexo',
      sourceUrl: link,
      sourceName: 'Jobdexo',
    };
  }

  private mapEmploymentType(type?: string): DiscoveredJob['employmentType'] {
    if (!type) return 'fulltime';
    const t = type.toUpperCase();
    if (t.includes('INTERN')) return 'internship';
    if (t.includes('PART')) return 'parttime';
    if (t.includes('CONTRACT') || t.includes('TEMPORARY')) return 'contract';
    return 'fulltime';
  }

  private checkFresherEligibility(data: any): boolean {
    const text = JSON.stringify(data).toLowerCase();
    return ['fresher', 'entry level', '0-1', '0-2', 'new grad', 'campus', 'no experience'].some(t => text.includes(t));
  }
}
