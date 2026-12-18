import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/index.js';
import { resumes, candidateProfiles, matchResults } from '../db/schema.js';
import { eq, desc } from 'drizzle-orm';
import { asyncHandler } from '../middleware/error.js';
import { config } from '../utils/config.js';
import { parseResume } from '../services/resume/parser.js';
import { extractProfileFromText } from '../services/resume/profile-extractor.js';
import { logger } from '../utils/logger.js';

// Ensure upload directory exists
fs.mkdirSync(config.uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `resume_${Date.now()}_${uuidv4().slice(0, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.maxFileSize },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF and DOCX files are allowed'));
    }
  },
});

const router = Router();

// POST /api/resume/upload — Upload resume
router.post('/upload', upload.single('resume'), asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({ error: 'No file uploaded' });
    return;
  }

  const file = req.file;
  logger.info(`Resume uploaded: ${file.originalname} (${file.size} bytes)`);

  // Deactivate previous resumes
  db.update(resumes).set({ isActive: false }).where(eq(resumes.isActive, true)).run();

  // Get next version number
  const lastResume = db.select()
    .from(resumes)
    .orderBy(desc(resumes.version))
    .limit(1)
    .get();
  const nextVersion = (lastResume?.version ?? 0) + 1;

  // Extract text
  let extractedText = '';
  try {
    extractedText = await parseResume(file.path, file.mimetype);
  } catch (err) {
    logger.error('Resume parsing failed', err);
    extractedText = '[Text extraction failed — please check the file format]';
  }

  const resumeId = uuidv4();
  const now = new Date().toISOString();

  db.insert(resumes).values({
    id: resumeId,
    filename: file.originalname,
    originalPath: file.path,
    mimeType: file.mimetype,
    fileSize: file.size,
    extractedText,
    version: nextVersion,
    isActive: true,
    createdAt: now,
  }).run();

  // Automatically extract structured profile from resume text
  const extracted = extractProfileFromText(extractedText);

  // Create or update candidate profile
  const existingProfile = db.select()
    .from(candidateProfiles)
    .limit(1)
    .get();

  if (existingProfile) {
    db.update(candidateProfiles)
      .set({
        resumeId,
        name: extracted.name,
        email: extracted.email,
        phone: extracted.phone,
        location: extracted.location,
        summary: extracted.summary,
        skills: JSON.stringify(extracted.skills),
        education: JSON.stringify(extracted.education),
        experience: JSON.stringify(extracted.experience),
        projects: JSON.stringify(extracted.projects),
        certifications: JSON.stringify(extracted.certifications),
        lastEditedAt: now,
        updatedAt: now,
      })
      .where(eq(candidateProfiles.id, existingProfile.id))
      .run();
  } else {
    db.insert(candidateProfiles).values({
      id: uuidv4(),
      resumeId,
      name: extracted.name,
      email: extracted.email,
      phone: extracted.phone,
      location: extracted.location,
      summary: extracted.summary,
      skills: JSON.stringify(extracted.skills),
      education: JSON.stringify(extracted.education),
      experience: JSON.stringify(extracted.experience),
      projects: JSON.stringify(extracted.projects),
      certifications: JSON.stringify(extracted.certifications),
      languages: '[]',
      interests: '[]',
      createdAt: now,
      updatedAt: now,
    }).run();
  }

  const updatedProfile = db.select().from(candidateProfiles).limit(1).get();

  res.json({
    id: resumeId,
    filename: file.originalname,
    version: nextVersion,
    extractedText,
    profile: updatedProfile,
    message: 'Resume uploaded and profile extracted successfully',
  });
}));

// GET /api/resume — Get active resume
router.get('/', asyncHandler(async (_req: Request, res: Response) => {
  const resume = db.select()
    .from(resumes)
    .where(eq(resumes.isActive, true))
    .limit(1)
    .get();

  if (!resume) {
    res.json({ resume: null, profile: null });
    return;
  }

  const profile = db.select()
    .from(candidateProfiles)
    .where(eq(candidateProfiles.resumeId, resume.id))
    .limit(1)
    .get();

  // If no profile linked to this resume, get any existing profile
  const profileData = profile ?? db.select().from(candidateProfiles).limit(1).get();

  res.json({
    resume: {
      ...resume,
      originalPath: undefined, // Don't expose file paths
    },
    profile: profileData ? {
      ...profileData,
      skills: JSON.parse(profileData.skills || '[]'),
      education: JSON.parse(profileData.education || '[]'),
      experience: JSON.parse(profileData.experience || '[]'),
      projects: JSON.parse(profileData.projects || '[]'),
      certifications: JSON.parse(profileData.certifications || '[]'),
      languages: JSON.parse(profileData.languages || '[]'),
      interests: JSON.parse(profileData.interests || '[]'),
    } : null,
  });
}));

// GET /api/resume/active — Get active resume
router.get('/active', asyncHandler(async (_req: Request, res: Response) => {
  const resume = db.select()
    .from(resumes)
    .where(eq(resumes.isActive, true))
    .limit(1)
    .get();

  if (!resume) {
    res.status(404).json({ error: 'No active resume found' });
    return;
  }

  res.json({
    ...resume,
    originalPath: undefined,
  });
}));

// GET /api/resume/profile — Get candidate profile
router.get('/profile', asyncHandler(async (_req: Request, res: Response) => {
  const profile = db.select().from(candidateProfiles).limit(1).get();
  if (!profile) {
    res.json(null);
    return;
  }
  res.json(profile);
}));

// POST /api/resume/:id/activate — Activate a specific resume version
router.post('/:id/activate', asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  db.update(resumes).set({ isActive: false }).run();
  db.update(resumes).set({ isActive: true }).where(eq(resumes.id, id)).run();
  const activated = db.select().from(resumes).where(eq(resumes.id, id)).get();
  res.json({ message: 'Resume activated', resume: activated });
}));

// GET /api/resume/all — Get all resume versions
router.get('/all', asyncHandler(async (_req: Request, res: Response) => {
  const allResumes = db.select({
    id: resumes.id,
    filename: resumes.filename,
    version: resumes.version,
    isActive: resumes.isActive,
    fileSize: resumes.fileSize,
    mimeType: resumes.mimeType,
    createdAt: resumes.createdAt,
  })
    .from(resumes)
    .orderBy(desc(resumes.version))
    .all();

  res.json(allResumes);
}));

// PUT /api/resume/profile — Update candidate profile
router.put('/profile', asyncHandler(async (req: Request, res: Response) => {
  const { name, email, phone, location, summary, skills, education, experience, projects, certifications, languages, interests } = req.body;
  const now = new Date().toISOString();

  let profile = db.select().from(candidateProfiles).limit(1).get();

  if (!profile) {
    const id = uuidv4();
    db.insert(candidateProfiles).values({
      id,
      name, email, phone, location, summary,
      skills: JSON.stringify(skills || []),
      education: JSON.stringify(education || []),
      experience: JSON.stringify(experience || []),
      projects: JSON.stringify(projects || []),
      certifications: JSON.stringify(certifications || []),
      languages: JSON.stringify(languages || []),
      interests: JSON.stringify(interests || []),
      lastEditedAt: now,
      createdAt: now,
      updatedAt: now,
    }).run();
    profile = db.select().from(candidateProfiles).where(eq(candidateProfiles.id, id)).get()!;
  } else {
    db.update(candidateProfiles).set({
      name, email, phone, location, summary,
      skills: JSON.stringify(skills || []),
      education: JSON.stringify(education || []),
      experience: JSON.stringify(experience || []),
      projects: JSON.stringify(projects || []),
      certifications: JSON.stringify(certifications || []),
      languages: JSON.stringify(languages || []),
      interests: JSON.stringify(interests || []),
      lastEditedAt: now,
      updatedAt: now,
    }).where(eq(candidateProfiles.id, profile.id)).run();
  }

  res.json({ success: true, message: 'Profile updated' });
}));

// GET /api/resume/download/:id — Download a resume file
router.get('/download/:id', asyncHandler(async (req: Request, res: Response) => {
  const resume = db.select().from(resumes).where(eq(resumes.id, String(req.params.id))).get();

  if (!resume) {
    res.status(404).json({ error: 'Resume not found' });
    return;
  }

  if (!fs.existsSync(resume.originalPath)) {
    res.status(404).json({ error: 'Resume file not found on disk' });
    return;
  }

  res.download(resume.originalPath, resume.filename);
}));

// POST /api/resume/text — Directly paste resume text
router.post('/text', asyncHandler(async (req: Request, res: Response) => {
  const { text, filename = 'My_Resume.txt' } = req.body;
  if (!text || text.trim().length < 30) {
    res.status(400).json({ error: 'Please provide valid resume content' });
    return;
  }

  // Deactivate others
  db.update(resumes).set({ isActive: false }).run();

  const lastResume = db.select().from(resumes).orderBy(desc(resumes.version)).limit(1).get();
  const nextVersion = (lastResume?.version ?? 0) + 1;
  const resumeId = uuidv4();
  const now = new Date().toISOString();

  db.insert(resumes).values({
    id: resumeId,
    filename,
    originalPath: 'pasted_text',
    mimeType: 'text/plain',
    fileSize: Buffer.byteLength(text, 'utf8'),
    extractedText: text.trim(),
    version: nextVersion,
    isActive: true,
    createdAt: now,
  }).run();

  // Extract structured profile
  const extracted = extractProfileFromText(text);
  const existingProfile = db.select().from(candidateProfiles).limit(1).get();

  if (existingProfile) {
    db.update(candidateProfiles)
      .set({
        resumeId,
        name: extracted.name,
        email: extracted.email,
        phone: extracted.phone,
        location: extracted.location,
        summary: extracted.summary,
        skills: JSON.stringify(extracted.skills),
        education: JSON.stringify(extracted.education),
        experience: JSON.stringify(extracted.experience),
        projects: JSON.stringify(extracted.projects),
        certifications: JSON.stringify(extracted.certifications),
        lastEditedAt: now,
        updatedAt: now,
      })
      .where(eq(candidateProfiles.id, existingProfile.id))
      .run();
  }

  res.json({ message: 'Resume text saved and profile generated', id: resumeId, profile: extracted });
}));

// DELETE /api/resume/:id — Delete a resume version
router.delete('/:id', asyncHandler(async (req: Request, res: Response) => {
  const resumeId = String(req.params.id);
  const target = db.select().from(resumes).where(eq(resumes.id, resumeId)).get();
  if (!target) {
    res.status(404).json({ error: 'Resume not found' });
    return;
  }

  // Remove dependent match results and detach candidate profile references before deleting
  db.delete(matchResults).where(eq(matchResults.resumeId, resumeId)).run();
  db.update(candidateProfiles).set({ resumeId: null }).where(eq(candidateProfiles.resumeId, resumeId)).run();

  db.delete(resumes).where(eq(resumes.id, resumeId)).run();

  // If active was deleted, make the latest remaining resume active
  if (target.isActive) {
    const remaining = db.select().from(resumes).orderBy(desc(resumes.version)).limit(1).get();
    if (remaining) {
      db.update(resumes).set({ isActive: true }).where(eq(resumes.id, remaining.id)).run();
      const extracted = extractProfileFromText(remaining.extractedText || '');
      const prof = db.select().from(candidateProfiles).limit(1).get();
      if (prof) {
        db.update(candidateProfiles).set({
          resumeId: remaining.id,
          name: extracted.name,
          email: extracted.email,
          phone: extracted.phone,
          location: extracted.location,
          summary: extracted.summary,
          skills: JSON.stringify(extracted.skills),
          education: JSON.stringify(extracted.education),
          experience: JSON.stringify(extracted.experience),
          projects: JSON.stringify(extracted.projects),
          certifications: JSON.stringify(extracted.certifications),
          updatedAt: new Date().toISOString(),
        }).where(eq(candidateProfiles.id, prof.id)).run();
      }
    }
  }

  res.json({ message: 'Resume deleted successfully' });
}));

export default router;
