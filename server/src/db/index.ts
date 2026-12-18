import Database from './sqlite-compat.js';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { mkdirSync } from 'fs';
import { dirname } from 'path';

// Ensure the database directory exists
const dbDir = dirname(config.databasePath);
mkdirSync(dbDir, { recursive: true });

const sqlite = new Database(config.databasePath);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');

export const db = drizzle(sqlite, { schema });

export function initializeDatabase() {
  logger.info('Initializing database...');

  // Create all tables using raw SQL from schema definitions
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      company TEXT NOT NULL,
      company_normalized TEXT NOT NULL,
      location TEXT,
      location_normalized TEXT,
      country TEXT,
      state TEXT,
      city TEXT,
      work_arrangement TEXT,
      employment_type TEXT,
      is_internship INTEGER DEFAULT 0,
      is_government INTEGER DEFAULT 0,
      salary_min REAL,
      salary_max REAL,
      salary_currency TEXT,
      salary_period TEXT,
      stipend TEXT,
      compensation_disclosed INTEGER DEFAULT 0,
      description TEXT,
      responsibilities TEXT,
      required_qualifications TEXT,
      preferred_qualifications TEXT,
      description_hash TEXT,
      experience_required TEXT,
      experience_years_min INTEGER,
      experience_years_max INTEGER,
      education_required TEXT,
      graduation_year TEXT,
      fresher_eligible INTEGER,
      application_url TEXT,
      application_url_type TEXT,
      application_url_verified INTEGER DEFAULT 0,
      application_url_broken INTEGER DEFAULT 0,
      posted_date TEXT,
      application_deadline TEXT,
      discovered_at TEXT NOT NULL,
      last_verified_at TEXT,
      government_org TEXT,
      notification_number TEXT,
      application_fee TEXT,
      exam_process TEXT,
      age_criteria TEXT,
      official_notification_url TEXT,
      job_status TEXT DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS job_sources (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES jobs(id),
      source_type TEXT NOT NULL,
      source_name TEXT,
      source_url TEXT,
      original_title TEXT,
      discovered_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      enabled INTEGER DEFAULT 1,
      config TEXT,
      last_scan_at TEXT,
      last_scan_status TEXT,
      last_error TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scans (
      id TEXT PRIMARY KEY,
      source_id TEXT REFERENCES sources(id),
      source_name TEXT,
      status TEXT NOT NULL,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      jobs_found INTEGER DEFAULT 0,
      jobs_new INTEGER DEFAULT 0,
      jobs_updated INTEGER DEFAULT 0,
      duplicates_removed INTEGER DEFAULT 0,
      errors TEXT,
      log_path TEXT
    );

    CREATE TABLE IF NOT EXISTS resumes (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      original_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      extracted_text TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS candidate_profiles (
      id TEXT PRIMARY KEY,
      resume_id TEXT REFERENCES resumes(id),
      name TEXT,
      email TEXT,
      phone TEXT,
      location TEXT,
      summary TEXT,
      skills TEXT,
      education TEXT,
      experience TEXT,
      projects TEXT,
      certifications TEXT,
      languages TEXT,
      interests TEXT,
      last_edited_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS match_results (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES jobs(id),
      resume_id TEXT NOT NULL REFERENCES resumes(id),
      resume_version INTEGER NOT NULL,
      description_hash TEXT NOT NULL,
      overall_score INTEGER NOT NULL,
      required_skill_score INTEGER,
      preferred_skill_score INTEGER,
      experience_score INTEGER,
      education_score INTEGER,
      project_relevance_score INTEGER,
      missing_mandatory TEXT,
      nice_to_have_gaps TEXT,
      deal_breakers TEXT,
      evidence TEXT,
      verdict TEXT,
      explanation TEXT,
      suggested_prep TEXT,
      full_analysis TEXT,
      model_used TEXT,
      tokens_used INTEGER,
      evaluated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES jobs(id),
      status TEXT NOT NULL DEFAULT 'not_applied',
      application_date TEXT,
      application_url_used TEXT,
      resume_version_used INTEGER,
      notes TEXT,
      confirmation_number TEXT,
      next_follow_up TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS application_history (
      id TEXT PRIMARY KEY,
      application_id TEXT NOT NULL REFERENCES applications(id),
      from_status TEXT,
      to_status TEXT NOT NULL,
      notes TEXT,
      changed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_usage (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      model TEXT,
      tokens_in INTEGER DEFAULT 0,
      tokens_out INTEGER DEFAULT 0,
      estimated_cost REAL,
      operation TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_jobs_company_normalized ON jobs(company_normalized);
    CREATE INDEX IF NOT EXISTS idx_jobs_description_hash ON jobs(description_hash);
    CREATE INDEX IF NOT EXISTS idx_jobs_posted_date ON jobs(posted_date);
    CREATE INDEX IF NOT EXISTS idx_jobs_deadline ON jobs(application_deadline);
    CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(job_status);
    CREATE INDEX IF NOT EXISTS idx_jobs_employment_type ON jobs(employment_type);
    CREATE INDEX IF NOT EXISTS idx_jobs_work_arrangement ON jobs(work_arrangement);
    CREATE INDEX IF NOT EXISTS idx_job_sources_job_id ON job_sources(job_id);
    CREATE INDEX IF NOT EXISTS idx_match_results_job_id ON match_results(job_id);
    CREATE INDEX IF NOT EXISTS idx_match_results_score ON match_results(overall_score);
    CREATE INDEX IF NOT EXISTS idx_applications_job_id ON applications(job_id);
    CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
  `);

  // Insert default sources if none exist
  const sourceCount = sqlite.prepare('SELECT COUNT(*) as count FROM sources').get() as { count: number };
  if (sourceCount.count === 0) {
    const now = new Date().toISOString();
    const insertSource = sqlite.prepare(
      'INSERT INTO sources (id, name, type, enabled, config, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertSource.run('src_jobdexo', 'Jobdexo', 'jobdexo', 1, '{}', now);
    insertSource.run('src_google', 'Google Search', 'google', 1, '{}', now);
    insertSource.run('src_linkedin', 'LinkedIn Jobs', 'linkedin', 1, '{}', now);
    insertSource.run('src_company', 'Company Careers', 'company_career', 1, '{}', now);
    insertSource.run('src_government', 'Government & Public Sector', 'government', 1, '{}', now);
    logger.info('Default sources created');
  }

  // Insert default settings if none exist
  const settingCount = sqlite.prepare('SELECT COUNT(*) as count FROM settings').get() as { count: number };
  if (settingCount.count === 0) {
    const now = new Date().toISOString();
    const insertSetting = sqlite.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)');
    insertSetting.run('scan_interval_minutes', '60', now);
    insertSetting.run('max_ai_evaluations_per_scan', '50', now);
    insertSetting.run('daily_ai_evaluation_limit', '200', now);
    insertSetting.run('min_match_score', '0', now);
    insertSetting.run('max_match_score', '100', now);
    insertSetting.run('auto_scan_enabled', 'true', now);
    insertSetting.run('scoring_rubric', JSON.stringify({
      required_technical_skills: 30,
      project_experience: 20,
      education_eligibility: 20,
      role_experience: 20,
      preferred_skills: 10,
    }), now);
    logger.info('Default settings created');
  }

  logger.info('Database initialized successfully');
}

export { sqlite };
