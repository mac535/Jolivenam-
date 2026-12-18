import React, { useState, useEffect } from 'react';
import { api } from '../services/api.ts';
import type { ScoringRubric, ApiUsage } from '../types/index.ts';

export const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [rubric, setRubric] = useState<ScoringRubric>({
    required_technical_skills: 30,
    project_experience: 20,
    education_eligibility: 20,
    role_experience: 20,
    preferred_skills: 10,
  });

  const [usage, setUsage] = useState<{
    todayUsage: { count: number; cost: number; tokens: number };
    allTimeUsage: { count: number; cost: number; tokens: number };
    dailyHistory: Array<{ date: string; count: number; cost: number }>;
  }>({
    todayUsage: { count: 0, cost: 0, tokens: 0 },
    allTimeUsage: { count: 0, cost: 0, tokens: 0 },
    dailyHistory: [],
  });

  const [isSaving, setIsSaving] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      const [settingsData, usageData] = await Promise.all([
        api.getSettings(),
        api.getApiUsage(),
      ]);
      setSettings(settingsData);
      setUsage(usageData);

      if (settingsData.scoring_rubric) {
        try {
          setRubric(JSON.parse(settingsData.scoring_rubric));
        } catch (e) {
          console.error('Failed to parse scoring rubric:', e);
        }
      }
    } catch (err) {
      console.error('Failed to fetch settings/usage:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const totalRubricWeight =
    rubric.required_technical_skills +
    rubric.project_experience +
    rubric.education_eligibility +
    rubric.role_experience +
    rubric.preferred_skills;

  const handleSaveSettings = async () => {
    if (totalRubricWeight !== 100) {
      alert(`Scoring rubric weights must sum to exactly 100% (currently ${totalRubricWeight}%).`);
      return;
    }

    setIsSaving(true);
    setFeedbackMsg(null);
    try {
      const updatedSettings = {
        ...settings,
        scoring_rubric: JSON.stringify(rubric),
      };
      await api.updateSettings(updatedSettings);
      setFeedbackMsg('✓ System settings & scoring rubric saved successfully!');
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      alert(`Failed to save settings: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="page-container">
      {/* Title */}
      <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
            AI Settings, Rubric & Cost Tracking
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
            Configure Claude evaluation parameters, calibrate scoring weights, and monitor token expenditures.
          </p>
        </div>

        <button
          className="btn btn-primary"
          onClick={handleSaveSettings}
          disabled={isSaving}
          id="btn-save-settings"
        >
          {isSaving ? 'Saving...' : '💾 Save Settings'}
        </button>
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

      {/* Grid: 2 Columns */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.75rem' }}>
        {/* Left Column: Weighted Scoring Rubric */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Brutal Scoring Rubric Weights</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Weights used by Claude to evaluate and rank every discovered vacancy.
              </p>
            </div>

            <div
              className={`score-badge score-badge-md ${
                totalRubricWeight === 100 ? 'score-high' : 'score-low'
              }`}
            >
              Total: {totalRubricWeight}%
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* 1. Required Technical Skills */}
            <div className="input-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ fontWeight: 600 }}>1. Required Technical Skills</span>
                <span style={{ color: 'var(--primary)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                  {rubric.required_technical_skills}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="60"
                step="5"
                className="slider-track"
                value={rubric.required_technical_skills}
                onChange={(e) =>
                  setRubric({ ...rubric, required_technical_skills: Number(e.target.value) })
                }
              />
              <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
                Core programming languages, frameworks, databases, and architectural prerequisites.
              </span>
            </div>

            {/* 2. Project & Practical Experience */}
            <div className="input-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ fontWeight: 600 }}>2. Relevant Projects & Practical Exp</span>
                <span style={{ color: 'var(--accent-purple)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                  {rubric.project_experience}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="50"
                step="5"
                className="slider-track"
                value={rubric.project_experience}
                onChange={(e) =>
                  setRubric({ ...rubric, project_experience: Number(e.target.value) })
                }
              />
              <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
                Direct evidence in GitHub repositories, personal side-projects, hackathons, and labs.
              </span>
            </div>

            {/* 3. Education & Eligibility */}
            <div className="input-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ fontWeight: 600 }}>3. Education, Batch & Degree Criteria</span>
                <span style={{ color: 'var(--score-high)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                  {rubric.education_eligibility}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="40"
                step="5"
                className="slider-track"
                value={rubric.education_eligibility}
                onChange={(e) =>
                  setRubric({ ...rubric, education_eligibility: Number(e.target.value) })
                }
              />
              <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
                B.Tech/BE requirement, 2024-2026 graduation batch eligibility, and CGPA thresholds.
              </span>
            </div>

            {/* 4. Role-Specific Experience */}
            <div className="input-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ fontWeight: 600 }}>4. Role-Specific Experience Requirements</span>
                <span style={{ color: 'var(--score-medium)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                  {rubric.role_experience}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="40"
                step="5"
                className="slider-track"
                value={rubric.role_experience}
                onChange={(e) =>
                  setRubric({ ...rubric, role_experience: Number(e.target.value) })
                }
              />
              <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
                Prior internships or engineering responsibilities (calibrated for freshers).
              </span>
            </div>

            {/* 5. Preferred Skills */}
            <div className="input-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ fontWeight: 600 }}>5. Preferred & Nice-to-Have Skills</span>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                  {rubric.preferred_skills}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="30"
                step="5"
                className="slider-track"
                value={rubric.preferred_skills}
                onChange={(e) =>
                  setRubric({ ...rubric, preferred_skills: Number(e.target.value) })
                }
              />
              <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
                Desirable secondary skills (cloud certifications, Linux administration, Docker).
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: AI Model, Limits & Usage Dashboard */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* AI Model & Controls */}
          <div className="card">
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '1rem' }}>
              Claude AI Model & Automation Limits
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="input-group">
                <label className="label">Evaluation Model</label>
                <select
                  className="select"
                  value={settings.claude_model || 'claude-3-5-sonnet-20241022'}
                  onChange={(e) => setSettings({ ...settings, claude_model: e.target.value })}
                >
                  <option value="claude-3-5-sonnet-20241022">
                    Claude 3.5 Sonnet (Recommended — Most rigorous analysis)
                  </option>
                  <option value="claude-3-5-haiku-20241022">
                    Claude 3.5 Haiku (Ultra-fast, lowest cost per token)
                  </option>
                  <option value="claude-3-opus-20240229">
                    Claude 3 Opus (Maximum depth)
                  </option>
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="input-group">
                  <label className="label">Daily AI Evaluation Limit</label>
                  <input
                    type="number"
                    className="input"
                    value={settings.daily_ai_evaluation_limit || '200'}
                    onChange={(e) =>
                      setSettings({ ...settings, daily_ai_evaluation_limit: e.target.value })
                    }
                  />
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    Hard stop to prevent accidental API bills.
                  </span>
                </div>

                <div className="input-group">
                  <label className="label">Scan Interval (Minutes)</label>
                  <input
                    type="number"
                    className="input"
                    value={settings.scan_interval_minutes || '60'}
                    onChange={(e) =>
                      setSettings({ ...settings, scan_interval_minutes: e.target.value })
                    }
                  />
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    Periodic node-cron background discovery.
                  </span>
                </div>
              </div>

              <div
                style={{
                  padding: '0.85rem',
                  background: 'rgba(56, 189, 248, 0.05)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.78rem',
                  color: 'var(--text-secondary)',
                }}
              >
                🔒 <strong>Security Guarantee:</strong> Your Anthropic API key is stored securely in your local
                server <code>.env</code> file. It is never exposed over client network requests or shared publicly.
              </div>
            </div>
          </div>

          {/* Cost & Token Usage Dashboard */}
          <div className="card">
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '1rem' }}>
              API Usage & Cost Dashboard
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
              <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>TODAY'S USAGE</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--primary)', marginTop: '0.25rem' }}>
                  {usage.todayUsage.count} evals
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                  ≈ ${usage.todayUsage.cost.toFixed(4)} USD • {(usage.todayUsage.tokens / 1000).toFixed(1)}k tokens
                </div>
              </div>

              <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>ALL-TIME USAGE</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--score-high)', marginTop: '0.25rem' }}>
                  {usage.allTimeUsage.count} evals
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                  ≈ ${usage.allTimeUsage.cost.toFixed(4)} USD • {(usage.allTimeUsage.tokens / 1000).toFixed(1)}k tokens
                </div>
              </div>
            </div>

            {usage.dailyHistory.length > 0 && (
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                  Recent Daily Activity History:
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.78rem' }}>
                  {usage.dailyHistory.map((item) => (
                    <div
                      key={item.date}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '0.4rem 0.6rem',
                        background: 'var(--bg-secondary)',
                        borderRadius: 'var(--radius-sm)',
                      }}
                    >
                      <span>📅 {item.date}</span>
                      <span><strong>{item.count}</strong> evaluations</span>
                      <span style={{ color: 'var(--score-high)' }}>${item.cost.toFixed(4)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
