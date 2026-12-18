import Database from './sqlite-compat.js';
import { extractProfileFromText } from '../services/resume/profile-extractor.js';

const sqlite = new Database('./data/jobhunter.db');

// Disable FK momentarily to clean up old references
sqlite.exec("PRAGMA foreign_keys = OFF;");

// Clear match results
sqlite.prepare("DELETE FROM match_results").run();

// Find Maria's resume
const mariaResume = sqlite.prepare("SELECT id, extracted_text FROM resumes WHERE filename LIKE '%Maria%' ORDER BY version DESC LIMIT 1").get() as any;

if (mariaResume) {
  // Set as active
  sqlite.prepare("UPDATE resumes SET is_active = 0").run();
  sqlite.prepare("UPDATE resumes SET is_active = 1, version = 1 WHERE id = ?").run(mariaResume.id);
  
  // Extract Maria's profile
  const profile = extractProfileFromText(mariaResume.extracted_text);
  console.log('Extracted Profile for Maria:', profile.name, profile.email, profile.skills.length, 'skills');

  // Update candidate profile
  sqlite.prepare("DELETE FROM candidate_profiles").run();
  sqlite.prepare(`
    INSERT INTO candidate_profiles (
      id, resume_id, name, email, phone, location, summary, skills, education, experience, projects, certifications, languages, interests, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'prof_maria_01',
    mariaResume.id,
    profile.name,
    profile.email,
    profile.phone,
    profile.location,
    profile.summary,
    JSON.stringify(profile.skills),
    JSON.stringify(profile.education),
    JSON.stringify(profile.experience),
    JSON.stringify(profile.projects),
    JSON.stringify(profile.certifications),
    '[]',
    '[]',
    new Date().toISOString(),
    new Date().toISOString()
  );

  // Delete seeded dummy resume and duplicate versions
  sqlite.prepare("DELETE FROM resumes WHERE id = 'res_sample_fresher_01'").run();
  sqlite.prepare("DELETE FROM resumes WHERE id != ?").run(mariaResume.id);

  console.log('Database successfully cleaned and updated with Maria Alex Chakola profile!');
} else {
  console.log('Maria resume not found in DB');
}

sqlite.exec("PRAGMA foreign_keys = ON;");
