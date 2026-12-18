import React, { useState } from 'react';
import { api } from '../../services/api.ts';

interface QuickCheckPanelProps {
  onJobsAdded: () => void;
}

export const QuickCheckPanel: React.FC<QuickCheckPanelProps> = ({ onJobsAdded }) => {
  const [mode, setMode] = useState<'url' | 'text'>('url');
  const [careerUrl, setCareerUrl] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [company, setCompany] = useState('');
  const [jobText, setJobText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urlResults, setUrlResults] = useState<any[] | null>(null);
  const [textResult, setTextResult] = useState<{ canApply: boolean; matchResult: any } | null>(null);

  const handleScrapeUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!careerUrl.trim()) return;
    setLoading(true);
    setError(null);
    setUrlResults(null);
    try {
      const res = await api.scrapeUrlAndMatch(careerUrl.trim());
      setUrlResults(res.results || []);
      onJobsAdded();
    } catch (err: any) {
      setError(err.message || 'Failed to scrape and match URL.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobText.trim()) return;
    setLoading(true);
    setError(null);
    setTextResult(null);
    try {
      const res = await api.checkJobText(jobText.trim(), jobTitle.trim() || undefined, company.trim() || undefined);
      setTextResult(res);
    } catch (err: any) {
      setError(err.message || 'Failed to evaluate job description.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card" style={{ padding: '1rem 1.25rem', marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>
            Quick Check: Scrape Company Career Link or Paste Any Job
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Paste a Deloitte / LinkedIn / company career URL to scrape &amp; match, or paste a JD to see if you can apply &amp; what skills to edit.
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'url' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => { setMode('url'); setError(null); }}
          >
            Career / Job URL
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'text' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => { setMode('text'); setError(null); }}
          >
            Paste Job &amp; Edit Tips
          </button>
        </div>
      </div>

      {mode === 'url' ? (
        <form onSubmit={handleScrapeUrl} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <input
            type="url"
            className="input"
            style={{ flex: '1 1 320px' }}
            placeholder="https://apply.deloitte.com/... or https://www.linkedin.com/jobs/view/... or any career link"
            value={careerUrl}
            onChange={(e) => setCareerUrl(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
            {loading ? 'Scraping & Matching...' : 'Scrape & Match'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleCheckText} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <input
              type="text"
              className="input"
              style={{ flex: '1 1 200px' }}
              placeholder="Job Title (optional, e.g. Analyst)"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
            />
            <input
              type="text"
              className="input"
              style={{ flex: '1 1 200px' }}
              placeholder="Company (optional, e.g. Deloitte)"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
          </div>
          <textarea
            className="input"
            rows={4}
            placeholder="Paste the full job description here..."
            value={jobText}
            onChange={(e) => setJobText(e.target.value)}
            required
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
              {loading ? 'Analyzing Fit & Resume Edits...' : 'Check If I Can Apply'}
            </button>
          </div>
        </form>
      )}

      {error && (
        <div style={{ marginTop: '0.75rem', padding: '0.6rem 0.85rem', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.12)', color: '#f87171', fontSize: '0.82rem' }}>
          {error}
        </div>
      )}

      {urlResults && urlResults.length > 0 && (
        <div style={{ marginTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            Best Matches Found ({urlResults.length} job{urlResults.length > 1 ? 's' : ''}, sorted by fit):
          </div>
          {urlResults.map((r, idx) => (
            <div key={idx} style={{ padding: '0.7rem 0.9rem', borderRadius: '8px', background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700, fontSize: '0.88rem', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span>{r.job.title} — {r.job.company}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <span style={{ color: r.matchResult.overallScore >= 65 ? '#4ade80' : '#fbbf24' }}>
                    {r.matchResult.overallScore}% ({r.matchResult.verdict})
                  </span>
                  {r.job.applicationUrl && (
                    <a
                      href={r.job.applicationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem' }}
                    >
                      Apply ↗
                    </a>
                  )}
                </div>
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                {r.matchResult.explanation}
              </div>
              {Array.isArray(r.matchResult.resumeEdits) && r.matchResult.resumeEdits.length > 0 && (
                <ul style={{ margin: '0.4rem 0 0 1.1rem', fontSize: '0.78rem', color: 'var(--text-main)' }}>
                  {r.matchResult.resumeEdits.map((edit: string, i: number) => (
                    <li key={i}>{edit}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {textResult && (
        <div style={{ marginTop: '0.85rem', padding: '0.8rem 1rem', borderRadius: '8px', background: 'rgba(139, 92, 246, 0.08)', border: '1px solid rgba(139, 92, 246, 0.25)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700, fontSize: '0.9rem' }}>
            <span>
              {textResult.canApply ? '✅ You Can Apply' : '⚠️ Needs Prep / Resume Edits First'}
            </span>
            <span style={{ color: textResult.matchResult.overallScore >= 65 ? '#4ade80' : '#fbbf24' }}>
              Score: {textResult.matchResult.overallScore}% ({textResult.matchResult.verdict})
            </span>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0.35rem 0' }}>
            {textResult.matchResult.explanation}
          </p>
          {textResult.matchResult.dealBreakers?.length > 0 && (
            <div style={{ fontSize: '0.78rem', color: '#f87171', marginTop: '0.35rem' }}>
              <strong>Deal-breakers:</strong> {textResult.matchResult.dealBreakers.join(' • ')}
            </div>
          )}
          {textResult.matchResult.missingMandatory?.length > 0 && (
            <div style={{ fontSize: '0.78rem', color: '#fbbf24', marginTop: '0.35rem' }}>
              <strong>Missing Mandatory Skills:</strong> {textResult.matchResult.missingMandatory.join(', ')}
            </div>
          )}
          {textResult.matchResult.resumeEdits?.length > 0 && (
            <div style={{ marginTop: '0.45rem', fontSize: '0.8rem' }}>
              <strong>Recommended Resume Skill/Bullet Edits:</strong>
              <ul style={{ margin: '0.25rem 0 0 1.1rem' }}>
                {textResult.matchResult.resumeEdits.map((edit: string, i: number) => (
                  <li key={i}>{edit}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
