import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api.ts';
import type { Resume, CandidateProfile } from '../types/index.ts';

export const ResumePage: React.FC = () => {
  const [activeResume, setActiveResume] = useState<Resume | null>(null);
  const [allResumes, setAllResumes] = useState<Resume[]>([]);
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isReevaluating, setIsReevaluating] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [newSkill, setNewSkill] = useState('');

  // Paste text state
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [pastedFilename, setPastedFilename] = useState('My_Resume.txt');
  const [isSavingText, setIsSavingText] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchData = async () => {
    try {
      const [resActive, resList, prof] = await Promise.all([
        api.getActiveResume(),
        api.getAllResumes(),
        api.getCandidateProfile(),
      ]);
      setActiveResume(resActive);
      setAllResumes(resList);
      setProfile(prof);
    } catch (err) {
      console.error('Failed to fetch resume/profile:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setFeedbackMsg(null);
    try {
      const res = await api.uploadResume(file);
      setActiveResume(res.resume);
      setProfile(res.profile);
      setFeedbackMsg(`✓ Resume "${file.name}" uploaded and parsed successfully!`);
      fetchData();
    } catch (err: any) {
      alert(`Upload failed: ${err.message}`);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePasteSubmit = async () => {
    if (!pastedText.trim() || pastedText.trim().length < 30) {
      alert('Please enter your full resume text.');
      return;
    }

    setIsSavingText(true);
    try {
      await api.pasteResumeText(pastedText, pastedFilename);
      setFeedbackMsg('✓ Resume text parsed and candidate profile updated!');
      setShowPasteBox(false);
      setPastedText('');
      fetchData();
    } catch (err: any) {
      alert(`Failed to save resume text: ${err.message}`);
    } finally {
      setIsSavingText(false);
    }
  };

  const handleActivateResume = async (id: string) => {
    try {
      await api.activateResume(id);
      setFeedbackMsg('✓ Switched active resume version.');
      fetchData();
    } catch (err: any) {
      alert(`Failed to activate resume: ${err.message}`);
    }
  };

  const handleDeleteResume = async (id: string) => {
    if (!confirm('Are you sure you want to delete this resume?')) return;
    try {
      await api.deleteResume(id);
      setFeedbackMsg('✓ Resume deleted.');
      fetchData();
    } catch (err: any) {
      alert(`Failed to delete resume: ${err.message}`);
    }
  };

  const handleSaveProfile = async () => {
    if (!profile) return;
    setIsSavingProfile(true);
    setFeedbackMsg(null);
    try {
      const res = await api.updateCandidateProfile(profile);
      setProfile(res.profile);
      setFeedbackMsg('✓ Profile changes saved successfully!');
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      alert(`Failed to save profile: ${err.message}`);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleReevaluateAll = async () => {
    setIsReevaluating(true);
    setFeedbackMsg(null);
    try {
      const res = await api.evaluateBatch(undefined, 50);
      setFeedbackMsg(`✓ AI Match completed! Evaluated ${res.evaluated} vacancies against ${profile?.name || 'your'} profile.`);
      fetchData();
    } catch (err: any) {
      alert(`Batch evaluation error: ${err.message}`);
    } finally {
      setIsReevaluating(false);
    }
  };

  // Skill management helpers
  const getSkillsList = (): string[] => {
    if (!profile?.skills) return [];
    try {
      const parsed = JSON.parse(profile.skills);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return profile.skills.split(',').map((s) => s.trim()).filter(Boolean);
    }
  };

  const addSkill = () => {
    if (!newSkill.trim() || !profile) return;
    const current = getSkillsList();
    if (!current.includes(newSkill.trim())) {
      const updated = [...current, newSkill.trim()];
      setProfile({ ...profile, skills: JSON.stringify(updated) });
    }
    setNewSkill('');
  };

  const removeSkill = (skillToRemove: string) => {
    if (!profile) return;
    const current = getSkillsList();
    const updated = current.filter((s) => s !== skillToRemove);
    setProfile({ ...profile, skills: JSON.stringify(updated) });
  };

  return (
    <div className="page-container">
      {/* Title */}
      <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
            Resume Intelligence & Candidate Profile
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
            Active Profile: <strong style={{ color: 'var(--primary)' }}>{profile?.name || 'Your Profile'}</strong> • Scraping aggregates all jobs together, matching evaluates your fit separately on demand.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button
            className="btn btn-primary"
            onClick={handleReevaluateAll}
            disabled={isReevaluating || !activeResume}
            id="btn-batch-reevaluate"
          >
            {isReevaluating ? 'Evaluating Matches...' : '⚡ Match All Jobs with My Resume'}
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div
          style={{
            padding: '0.85rem 1.25rem',
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: 'var(--radius-md)',
            color: 'var(--score-high)',
            fontSize: '0.875rem',
            fontWeight: 600,
            marginBottom: '1.5rem',
          }}
        >
          {feedbackMsg}
        </div>
      )}

      {/* Grid: Left Column Resume Upload & Versions / Right Column Profile Editor */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.75rem' }}>
        {/* Left Column: Upload & Versions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Upload Card */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>
                Upload or Paste Your Resume
              </h2>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setShowPasteBox(!showPasteBox)}
              >
                {showPasteBox ? '📁 Upload File' : '📋 Paste Text'}
              </button>
            </div>

            <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              Upload your engineering resume (PDF/DOCX/TXT). The parser will automatically extract your name, technical skills, projects, and education.
            </p>

            {showPasteBox ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <input
                  type="text"
                  className="input"
                  placeholder="Resume Title / Filename (e.g. Maria_Alex_Resume.txt)"
                  value={pastedFilename}
                  onChange={(e) => setPastedFilename(e.target.value)}
                />
                <textarea
                  className="textarea"
                  rows={8}
                  placeholder="Paste your raw resume text here..."
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => setShowPasteBox(false)}>
                    Cancel
                  </button>
                  <button className="btn btn-primary btn-sm" onClick={handlePasteSubmit} disabled={isSavingText}>
                    {isSavingText ? 'Extracting...' : 'Extract & Save Profile'}
                  </button>
                </div>
              </div>
            ) : (
              <div
                style={{
                  border: '2px dashed var(--border-medium)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '2rem 1.5rem',
                  textAlign: 'center',
                  background: 'rgba(255, 255, 255, 0.02)',
                  cursor: 'pointer',
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📁</div>
                <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                  {isUploading ? 'Parsing Resume with PDF Engine...' : 'Click to Browse or Drop Your Resume'}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  Supports .pdf, .docx, and .txt up to 10MB
                </div>
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  accept=".pdf,.docx,.doc,.txt"
                  onChange={handleFileUpload}
                  disabled={isUploading}
                />
              </div>
            )}

            {/* Active Resume Card */}
            {activeResume && (
              <div
                style={{
                  marginTop: '1.25rem',
                  padding: '1rem',
                  background: 'rgba(56, 189, 248, 0.08)',
                  border: '1px solid rgba(56, 189, 248, 0.25)',
                  borderRadius: 'var(--radius-md)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--primary)' }}>
                    ✅ Active Match Resume
                  </div>
                  <span className="badge badge-remote">Version {activeResume.version}</span>
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-main)', marginTop: '0.35rem' }}>
                  📄 <strong>{activeResume.filename}</strong> ({(activeResume.fileSize / 1024).toFixed(1)} KB)
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  Uploaded: {new Date(activeResume.createdAt).toLocaleString()}
                </div>
              </div>
            )}
          </div>

          {/* Resume Version History */}
          <div className="card">
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.75rem' }}>
              Your Uploaded Resumes ({allResumes.length})
            </h2>
            {allResumes.length === 0 ? (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No resumes uploaded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {allResumes.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.75rem 1rem',
                      background: r.isActive ? 'rgba(56, 189, 248, 0.08)' : 'var(--bg-secondary)',
                      border: r.isActive ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                        {r.filename} {r.isActive && <span style={{ color: 'var(--primary)' }}>● Active</span>}
                      </div>
                      <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
                        v{r.version} • {new Date(r.createdAt).toLocaleDateString()} • {(r.fileSize / 1024).toFixed(1)} KB
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                      {!r.isActive && (
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: '0.75rem' }}
                          onClick={() => handleActivateResume(r.id)}
                        >
                          Set Active
                        </button>
                      )}
                      <button
                        className="btn btn-danger btn-sm"
                        style={{ fontSize: '0.75rem', padding: '0.3rem 0.5rem' }}
                        onClick={() => handleDeleteResume(r.id)}
                        title="Delete this resume"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Extracted Text Snippet */}
          {activeResume?.extractedText && (
            <div className="card">
              <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Parsed Resume Text ({activeResume.extractedText.length} characters)
              </h2>
              <div
                style={{
                  maxHeight: '220px',
                  overflowY: 'auto',
                  fontSize: '0.75rem',
                  fontFamily: 'var(--font-mono)',
                  color: 'var(--text-secondary)',
                  background: 'var(--bg-secondary)',
                  padding: '0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  whiteSpace: 'pre-line',
                }}
              >
                {activeResume.extractedText.slice(0, 2000)}...
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Candidate Profile Editor */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Editable Candidate Profile</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                These exact details are used by the matching engine to evaluate vacancies.
              </p>
            </div>
            <button
              className="btn btn-primary btn-sm"
              onClick={handleSaveProfile}
              disabled={isSavingProfile || !profile}
              id="btn-save-profile"
            >
              {isSavingProfile ? 'Saving...' : '💾 Save Changes'}
            </button>
          </div>

          {profile ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Contact Info */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="input-group">
                  <label className="label">Full Name</label>
                  <input
                    type="text"
                    className="input"
                    value={profile.name || ''}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  />
                </div>
                <div className="input-group">
                  <label className="label">Email Address</label>
                  <input
                    type="email"
                    className="input"
                    value={profile.email || ''}
                    onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  />
                </div>
                <div className="input-group">
                  <label className="label">Phone / WhatsApp</label>
                  <input
                    type="text"
                    className="input"
                    value={profile.phone || ''}
                    onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                  />
                </div>
                <div className="input-group">
                  <label className="label">Location (City, State, Country)</label>
                  <input
                    type="text"
                    className="input"
                    value={profile.location || ''}
                    onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                  />
                </div>
              </div>

              {/* Professional Summary */}
              <div className="input-group">
                <label className="label">Professional Summary</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={profile.summary || ''}
                  onChange={(e) => setProfile({ ...profile, summary: e.target.value })}
                />
              </div>

              {/* Technical Skills Tags */}
              <div className="input-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="label">Technical Skills & Proficiencies ({getSkillsList().length})</label>
                  <span style={{ fontSize: '0.75rem', color: 'var(--primary)' }}>Auto-extracted from your resume</span>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <input
                    type="text"
                    className="input"
                    placeholder="Add skill (e.g. Flutter, ROS2, React, Go)..."
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
                  />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={addSkill}>
                    + Add
                  </button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', minHeight: '40px', maxHeight: '180px', overflowY: 'auto' }}>
                  {getSkillsList().map((skill) => (
                    <span
                      key={skill}
                      className="badge"
                      style={{
                        background: 'rgba(56, 189, 248, 0.12)',
                        color: 'var(--primary)',
                        border: '1px solid rgba(56, 189, 248, 0.3)',
                        padding: '0.35rem 0.65rem',
                        fontSize: '0.8rem',
                      }}
                    >
                      {skill}
                      <button
                        type="button"
                        onClick={() => removeSkill(skill)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          marginLeft: '0.35rem',
                          cursor: 'pointer',
                          fontWeight: 700,
                        }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Education */}
              <div className="input-group">
                <label className="label">Education & Degree Details</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={profile.education || ''}
                  onChange={(e) => setProfile({ ...profile, education: e.target.value })}
                />
              </div>

              {/* Projects */}
              <div className="input-group">
                <label className="label">Featured Projects</label>
                <textarea
                  className="textarea"
                  rows={4}
                  value={profile.projects || ''}
                  onChange={(e) => setProfile({ ...profile, projects: e.target.value })}
                />
              </div>

              {/* Experience / Internships */}
              <div className="input-group">
                <label className="label">Work & Internship Experience</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={profile.experience || ''}
                  onChange={(e) => setProfile({ ...profile, experience: e.target.value })}
                />
              </div>

              {/* Certifications */}
              <div className="input-group">
                <label className="label">Certifications & Training</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={profile.certifications || ''}
                  onChange={(e) => setProfile({ ...profile, certifications: e.target.value })}
                />
              </div>
            </div>
          ) : (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem' }}>
              Upload your resume above to automatically generate your candidate profile.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
