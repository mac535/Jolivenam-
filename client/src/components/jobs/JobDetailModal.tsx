import React, { useState } from 'react';
import type { Job, MatchResult } from '../../types/index.ts';

interface JobDetailModalProps {
  job: Job;
  onClose: () => void;
  onUpdateApplication: (data: {
    status: string;
    notes?: string;
    confirmationNumber?: string;
    nextFollowUp?: string;
  }) => Promise<void>;
  onEvaluate: (jobId: string, force?: boolean) => Promise<void>;
  isEvaluating?: boolean;
}

export const JobDetailModal: React.FC<JobDetailModalProps> = ({
  job,
  onClose,
  onUpdateApplication,
  onEvaluate,
  isEvaluating,
}) => {
  const match: MatchResult | null = job.matchResult || null;
  const currentApp = job.application;

  const [appStatus, setAppStatus] = useState<string>(currentApp?.status || 'not_applied');
  const [appNotes, setAppNotes] = useState<string>(currentApp?.notes || '');
  const [confirmationNum, setConfirmationNum] = useState<string>(currentApp?.confirmationNumber || '');
  const [followUpDate, setFollowUpDate] = useState<string>(currentApp?.nextFollowUp || '');
  const [isSavingApp, setIsSavingApp] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleSaveApp = async () => {
    setIsSavingApp(true);
    try {
      await onUpdateApplication({
        status: appStatus,
        notes: appNotes,
        confirmationNumber: confirmationNum,
        nextFollowUp: followUpDate,
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } finally {
      setIsSavingApp(false);
    }
  };

  // Parse JSON helper
  const parseJsonArray = (val: string | null | undefined): string[] => {
    if (!val) return [];
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const missingMandatory = parseJsonArray(match?.missingMandatory);
  const niceToHaveGaps = parseJsonArray(match?.niceToHaveGaps);
  const dealBreakers = parseJsonArray(match?.dealBreakers);
  const evidence = parseJsonArray(match?.evidence);
  const suggestedPrep = parseJsonArray(match?.suggestedPrep);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        style={{ maxWidth: '850px' }}
        onClick={(e) => e.stopPropagation()}
        id="job-detail-modal"
      >
        {/* Header */}
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                {job.company}
              </span>
              {job.isGovernment && (
                <span className="badge badge-govt">🏛️ Official Government / PSU</span>
              )}
              {job.isInternship && (
                <span className="badge badge-intern">🎓 Internship</span>
              )}
              {job.fresherEligible && (
                <span className="badge badge-fresher">🌱 Fresher Eligible</span>
              )}
            </div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
              {job.title}
            </h2>
            <div style={{ display: 'flex', gap: '1rem', fontSize: '0.825rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
              <span>📍 {job.location || 'Location Not Specified'}</span>
              <span>🏢 {job.workArrangement ? job.workArrangement.toUpperCase() : 'ONSITE'}</span>
              <span>💼 {job.employmentType || 'Full-time'}</span>
              {job.applicationDeadline && (
                <span style={{ color: 'var(--score-medium)' }}>
                  ⏳ Deadline: {new Date(job.applicationDeadline).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} style={{ fontSize: '1.25rem' }}>
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Quick Apply & Verified Links Action Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'rgba(56, 189, 248, 0.05)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '1rem',
              flexWrap: 'wrap',
              gap: '0.75rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>
                {job.applicationUrlVerified ? '✅ Link Status: Verified & Live' : '🔗 Direct Application Portal'}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Discovered on: {new Date(job.discoveredAt).toLocaleDateString()} via{' '}
                {job.sources?.map((s) => s.sourceName || s.sourceType).join(', ') || 'Web Discovery'}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {job.applicationUrl && (
                <a
                  href={job.applicationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary"
                  id="modal-apply-btn"
                >
                  Apply Directly ↗
                </a>
              )}
              {job.officialNotificationUrl && (
                <a
                  href={job.officialNotificationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  id="modal-govt-pdf-btn"
                >
                  Official Govt PDF 📄
                </a>
              )}
            </div>
          </div>

          {/* Government Details if applicable */}
          {job.isGovernment && (
            <div
              style={{
                background: 'rgba(249, 115, 22, 0.08)',
                border: '1px solid rgba(249, 115, 22, 0.25)',
                borderRadius: 'var(--radius-md)',
                padding: '1rem',
              }}
            >
              <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#fb923c', marginBottom: '0.5rem' }}>
                🏛️ Public Sector / Government Recruitment Details
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', fontSize: '0.825rem' }}>
                <div><strong>Notification:</strong> {job.notificationNumber || 'Official Circular'}</div>
                <div><strong>Organization:</strong> {job.governmentOrg || job.company}</div>
                <div><strong>Application Fee:</strong> {job.applicationFee || 'See Notification'}</div>
                <div><strong>Selection / Exam:</strong> {job.examProcess || 'Written Exam / Merit / Interview'}</div>
                <div><strong>Age Criteria:</strong> {job.ageCriteria || 'As per Govt Norms'}</div>
              </div>
            </div>
          )}

          {/* BRUTAL AI RESUME MATCH SECTION */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-medium)',
              borderRadius: 'var(--radius-lg)',
              padding: '1.25rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '1.25rem' }}>🤖</span>
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>
                    Brutal AI Resume Assessment
                  </h3>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>
                    Uncompromising evaluation based on candidate resume evidence
                  </p>
                </div>
              </div>

              <button
                className="btn btn-secondary btn-sm"
                onClick={() => onEvaluate(job.id, true)}
                disabled={isEvaluating}
                id="btn-reevaluate-match"
              >
                {isEvaluating ? 'Evaluating with Claude...' : '⚡ Re-evaluate Match'}
              </button>
            </div>

            {match ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Score & Verdict banner */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1.25rem',
                    padding: '1rem',
                    background: 'rgba(0, 0, 0, 0.25)',
                    borderRadius: 'var(--radius-md)',
                  }}
                >
                  <div className={`score-badge score-badge-lg ${match.overallScore >= 80 ? 'score-high' : match.overallScore >= 65 ? 'score-good' : match.overallScore >= 45 ? 'score-medium' : 'score-low'}`}>
                    <div>
                      <div>{match.overallScore}%</div>
                      <div style={{ fontSize: '0.5rem', fontWeight: 700 }}>OVERALL</div>
                    </div>
                  </div>

                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.95rem', fontWeight: 700, textTransform: 'uppercase', color: match.overallScore >= 70 ? 'var(--score-high)' : 'var(--score-medium)' }}>
                        Verdict: {match.verdict ? match.verdict.replace('_', ' ') : 'ASSESSED'}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        • Model: {match.modelUsed || 'Claude Sonnet'}
                      </span>
                    </div>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-main)', marginTop: '0.25rem', lineHeight: 1.4 }}>
                      {match.explanation}
                    </p>
                  </div>
                </div>

                {/* Deal Breakers Alert if any */}
                {dealBreakers.length > 0 && (
                  <div className="dealbreaker-banner">
                    <div className="dealbreaker-title">
                      <span>⛔ CRITICAL DEAL BREAKERS</span>
                    </div>
                    <ul style={{ paddingLeft: '1.25rem', marginTop: '0.35rem' }}>
                      {dealBreakers.map((db, idx) => (
                        <li key={idx} className="dealbreaker-text">{db}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 5-Dimension Rubric Sub-Scores */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem' }}>
                  <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Tech Skills (30%)</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--primary)', fontFamily: 'var(--font-mono)' }}>
                      {match.requiredSkillScore ?? 0}%
                    </div>
                  </div>
                  <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Projects (20%)</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--accent-purple)', fontFamily: 'var(--font-mono)' }}>
                      {match.projectRelevanceScore ?? 0}%
                    </div>
                  </div>
                  <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Education (20%)</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--score-high)', fontFamily: 'var(--font-mono)' }}>
                      {match.educationScore ?? 0}%
                    </div>
                  </div>
                  <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Role Exp (20%)</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--score-medium)', fontFamily: 'var(--font-mono)' }}>
                      {match.experienceScore ?? 0}%
                    </div>
                  </div>
                  <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Preferred (10%)</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                      {match.preferredSkillScore ?? 0}%
                    </div>
                  </div>
                </div>

                {/* Evidence & Gaps Breakdown */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  {/* Evidence Matched */}
                  <div style={{ background: 'var(--bg-secondary)', padding: '0.85rem', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--score-high)', marginBottom: '0.35rem' }}>
                      ✓ Verified Resume Evidence ({evidence.length})
                    </div>
                    {evidence.length > 0 ? (
                      <ul style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        {evidence.map((ev, i) => (
                          <li key={i}>{ev}</li>
                        ))}
                      </ul>
                    ) : (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>No strong resume evidence detected.</div>
                    )}
                  </div>

                  {/* Missing Mandatory */}
                  <div style={{ background: 'var(--bg-secondary)', padding: '0.85rem', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--score-low)', marginBottom: '0.35rem' }}>
                      ✗ Missing Mandatory Skills ({missingMandatory.length})
                    </div>
                    {missingMandatory.length > 0 ? (
                      <ul style={{ fontSize: '0.78rem', color: '#fca5a5', paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        {missingMandatory.map((gap, i) => (
                          <li key={i}>{gap}</li>
                        ))}
                      </ul>
                    ) : (
                      <div style={{ fontSize: '0.75rem', color: 'var(--score-high)' }}>All core technical prerequisites matched!</div>
                    )}
                  </div>
                </div>

                {/* Suggested Prep */}
                {suggestedPrep.length > 0 && (
                  <div style={{ background: 'rgba(168, 85, 247, 0.08)', border: '1px solid rgba(168, 85, 247, 0.25)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent-purple)', marginBottom: '0.25rem' }}>
                      💡 Recommended Preparation Before Applying:
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {suggestedPrep.map((prep, i) => (
                        <span key={i} className="badge" style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#d8b4fe' }}>
                          • {prep}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-secondary)' }}>
                <p style={{ marginBottom: '0.75rem' }}>No AI match evaluated yet for this vacancy.</p>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => onEvaluate(job.id)}
                  disabled={isEvaluating}
                >
                  ⚡ Run Brutal Evaluation
                </button>
              </div>
            )}
          </div>

          {/* Full Job Description */}
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-main)' }}>
              Full Job Description & Role Requirements
            </h3>
            <div
              style={{
                background: 'var(--bg-secondary)',
                padding: '1.25rem',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.875rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.6,
                maxHeight: '300px',
                overflowY: 'auto',
                whiteSpace: 'pre-line',
              }}
            >
              {job.description || 'No detailed description provided by the source.'}
            </div>
          </div>

          {/* Application Tracker Section */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-medium)',
              borderRadius: 'var(--radius-lg)',
              padding: '1.25rem',
            }}
          >
            <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span>📌</span> Application Status & Progress Tracker
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
              <div className="input-group">
                <label className="label">Status</label>
                <select
                  className="select"
                  value={appStatus}
                  onChange={(e) => setAppStatus(e.target.value)}
                  id="app-status-select"
                >
                  <option value="not_applied">Not Applied (Saved)</option>
                  <option value="applied">Applied</option>
                  <option value="screening">Online Assessment / Screening</option>
                  <option value="interviewing">Interviewing</option>
                  <option value="offer">Offer Received 🎉</option>
                  <option value="rejected">Rejected</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div className="input-group">
                <label className="label">Confirmation / Ref Number</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. APP-94819"
                  value={confirmationNum}
                  onChange={(e) => setConfirmationNum(e.target.value)}
                />
              </div>

              <div className="input-group">
                <label className="label">Next Follow-up Date</label>
                <input
                  type="date"
                  className="input"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </div>
            </div>

            <div className="input-group" style={{ marginBottom: '1rem' }}>
              <label className="label">Application Notes (Interviewer notes, questions asked, prep thoughts)</label>
              <textarea
                className="textarea"
                rows={3}
                placeholder="Write any personal notes, dates, or contact persons..."
                value={appNotes}
                onChange={(e) => setAppNotes(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', alignItems: 'center' }}>
              {saveSuccess && (
                <span style={{ color: 'var(--score-high)', fontSize: '0.85rem' }}>
                  ✓ Application details updated!
                </span>
              )}
              <button
                className="btn btn-primary btn-sm"
                onClick={handleSaveApp}
                disabled={isSavingApp}
                id="btn-save-application"
              >
                {isSavingApp ? 'Saving...' : 'Save Application Changes'}
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
