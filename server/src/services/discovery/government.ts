import { SourceAdapter, DiscoveredJob, ScanResult } from './adapter.js';
import { logger } from '../../utils/logger.js';

/**
 * Government & Public Sector jobs adapter.
 * Searches official Indian government job portals and PSU websites.
 * Focuses on technical/IT vacancies suitable for engineering graduates.
 */
export class GovernmentJobsAdapter implements SourceAdapter {
  name = 'Government & Public Sector';
  type = 'government';

  // Official government job portals
  private portals = [
    {
      name: 'NCS (National Career Service)',
      url: 'https://www.ncs.gov.in',
      searchUrl: 'https://www.ncs.gov.in/job-seeker/Pages/SearchJobs.aspx',
    },
    {
      name: 'Sarkari Result',
      url: 'https://www.sarkariresult.com',
      type: 'aggregator',
    },
    {
      name: 'Free Job Alert',
      url: 'https://www.freejobalert.com',
      type: 'aggregator',
    },
  ];

  private searchTerms = [
    'IT officer government recruitment',
    'software engineer government India',
    'computer science government jobs India',
    'ISRO recruitment',
    'DRDO recruitment engineer',
    'NIELIT recruitment',
    'BEL recruitment engineer',
    'PSU recruitment engineer trainee',
    'government graduate engineer trainee',
    'NIC recruitment',
    'CDAC recruitment',
  ];

  isConfigured(): boolean {
    return true;
  }

  getLimitations(): string[] {
    return [
      'Government jobs: Relies on publicly accessible government portals',
      'Many government sites have inconsistent formats and may be difficult to parse',
      'Official notifications are prioritised, but some may come through aggregator sites',
      'Application deadlines are critical for government jobs — verify on official portals',
      'Exam schedules, admit cards, and results are not tracked',
      'Some government sites may block automated access',
    ];
  }

  async discover(searchConfig?: any): Promise<ScanResult> {
    const jobs: DiscoveredJob[] = [];
    const errors: string[] = [];

    // Try official government job RSS/pages
    for (const portal of this.portals) {
      try {
        logger.info(`Government Jobs: Checking ${portal.name}`);

        const response = await fetch(portal.url, {
          headers: {
            'User-Agent': 'JoliAnveshikkam-JobHunter/1.0 (personal job search tool)',
            'Accept': 'text/html',
          },
          signal: AbortSignal.timeout(15000),
        });

        if (!response.ok) {
          errors.push(`${portal.name}: HTTP ${response.status}`);
          continue;
        }

        const html = await response.text();
        const parsed = this.parseGovernmentPage(html, portal);
        jobs.push(...parsed);

        await new Promise(resolve => setTimeout(resolve, 2000));
      } catch (err: any) {
        errors.push(`${portal.name}: ${err.message}`);
      }
    }

    // Also try RSS feed for Sarkari Result if available
    try {
      const rssJobs = await this.fetchRssJobs();
      jobs.push(...rssJobs);
    } catch (err: any) {
      errors.push(`Government RSS: ${err.message}`);
    }

    return { jobs, errors, totalFound: jobs.length };
  }

  private parseGovernmentPage(html: string, portal: any): DiscoveredJob[] {
    const jobs: DiscoveredJob[] = [];

    // Try JSON-LD first
    const jsonLdPattern = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let match;
    while ((match = jsonLdPattern.exec(html)) !== null) {
      try {
        const data = JSON.parse(match[1]);
        if (data['@type'] === 'JobPosting') {
          jobs.push(this.jsonLdToGovJob(data, portal));
        }
      } catch {}
    }

    // Look for common government job posting patterns
    const techKeywords = ['engineer', 'developer', 'it officer', 'programmer', 'computer', 'software', 'technical', 'scientist', 'analyst'];
    const linkPattern = /<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    let linkMatch;

    while ((linkMatch = linkPattern.exec(html)) !== null) {
      const href = linkMatch[1];
      const text = linkMatch[2].replace(/<[^>]*>/g, '').trim();

      if (text.length < 10 || text.length > 200) continue;
      if (!techKeywords.some(kw => text.toLowerCase().includes(kw))) continue;

      const fullUrl = href.startsWith('http') ? href : new URL(href, portal.url).toString();

      // Extract dates from surrounding text
      const datePattern = /(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/g;
      const dates = text.match(datePattern) || [];

      jobs.push({
        title: text,
        company: this.extractOrg(text) || portal.name,
        isGovernment: true,
        governmentOrg: this.extractOrg(text),
        applicationUrl: fullUrl,
        applicationUrlType: portal.type === 'aggregator' ? 'third_party' : 'official',
        officialNotificationUrl: fullUrl,
        applicationDeadline: dates.length > 0 ? this.parseDate(dates[dates.length - 1]) : undefined,
        employmentType: text.toLowerCase().includes('trainee') ? 'graduate_trainee' : 'fulltime',
        sourceType: 'government',
        sourceUrl: fullUrl,
        sourceName: portal.name,
      });
    }

    return jobs;
  }

  private jsonLdToGovJob(data: any, portal: any): DiscoveredJob {
    return {
      title: data.title || 'Government Position',
      company: data.hiringOrganization?.name || portal.name,
      location: data.jobLocation?.address?.addressLocality,
      country: 'India',
      isGovernment: true,
      governmentOrg: data.hiringOrganization?.name,
      description: data.description?.replace(/<[^>]*>/g, ' ').trim(),
      applicationUrl: data.url || portal.url,
      applicationUrlType: 'official',
      officialNotificationUrl: data.url,
      postedDate: data.datePosted,
      applicationDeadline: data.validThrough,
      educationRequired: data.educationRequirements?.credentialCategory,
      employmentType: 'fulltime',
      sourceType: 'government',
      sourceUrl: data.url || portal.url,
      sourceName: portal.name,
    };
  }

  private async fetchRssJobs(): Promise<DiscoveredJob[]> {
    // Try common government job RSS feeds
    const rssUrls = [
      'https://www.ncs.gov.in/Pages/RSS.aspx',
    ];

    const jobs: DiscoveredJob[] = [];

    for (const rssUrl of rssUrls) {
      try {
        const response = await fetch(rssUrl, {
          headers: { 'Accept': 'application/rss+xml, application/xml, text/xml' },
          signal: AbortSignal.timeout(10000),
        });

        if (!response.ok) continue;

        const xml = await response.text();
        const items = this.parseRssItems(xml);

        for (const item of items) {
          if (this.isTechJob(item.title)) {
            jobs.push({
              title: item.title,
              company: item.author || 'Government of India',
              isGovernment: true,
              governmentOrg: item.author,
              description: item.description,
              applicationUrl: item.link,
              applicationUrlType: 'official',
              officialNotificationUrl: item.link,
              postedDate: item.pubDate,
              sourceType: 'government',
              sourceUrl: item.link,
              sourceName: 'Government RSS',
            });
          }
        }
      } catch {
        // RSS feed not available
      }
    }

    return jobs;
  }

  private parseRssItems(xml: string): Array<{ title: string; link: string; description: string; pubDate?: string; author?: string }> {
    const items: any[] = [];
    const itemPattern = /<item>([\s\S]*?)<\/item>/gi;
    let match;

    while ((match = itemPattern.exec(xml)) !== null) {
      const content = match[1];
      items.push({
        title: this.extractXmlTag(content, 'title'),
        link: this.extractXmlTag(content, 'link'),
        description: this.extractXmlTag(content, 'description')?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, ''),
        pubDate: this.extractXmlTag(content, 'pubDate'),
        author: this.extractXmlTag(content, 'author') || this.extractXmlTag(content, 'dc:creator'),
      });
    }

    return items;
  }

  private extractXmlTag(xml: string, tag: string): string {
    const match = xml.match(new RegExp(`<${tag}[^>]*>(.*?)</${tag}>`, 's'));
    return match ? match[1].trim() : '';
  }

  private extractOrg(text: string): string {
    const orgs = ['ISRO', 'DRDO', 'NIELIT', 'BEL', 'HAL', 'BHEL', 'ONGC', 'IOCL', 'NTPC', 'SAIL',
      'NIC', 'CDAC', 'BARC', 'ECIL', 'ITI', 'BSNL', 'MTNL', 'IRCTC', 'RRB', 'SSC', 'UPSC'];
    const upper = text.toUpperCase();
    return orgs.find(org => upper.includes(org)) || '';
  }

  private isTechJob(title: string): boolean {
    const keywords = ['engineer', 'developer', 'programmer', 'scientist', 'technical', 'it ', 'computer', 'software', 'data', 'cyber', 'network', 'analyst'];
    const t = title.toLowerCase();
    return keywords.some(kw => t.includes(kw));
  }

  private parseDate(dateStr: string): string | undefined {
    try {
      const parts = dateStr.split(/[\/\-\.]/);
      if (parts.length !== 3) return undefined;
      const [d, m, y] = parts;
      const year = y.length === 2 ? `20${y}` : y;
      return `${year}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    } catch {
      return undefined;
    }
  }
}
