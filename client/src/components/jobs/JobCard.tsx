import React from 'react';
import type { Job } from '../../types/index.ts';

interface JobCardProps {
  job: Job;
  onSelect: (job: Job) => void;
  onQuickApplyToggle: (job: Job) => void;
  onEvaluate: (jobId: string) => void;
  isEvaluating?: boolean;
}

export const JobCard: React.FC<JobCardProps> = ({
  job,
  onSelect,
  onQuickApplyToggle,
  onEvaluate,
  isEvaluating,
}) => {
  const match = job.matchResult;
  const isApplied = job.application && job.application.status !== 'not_applied';

  // Score styling
  const getScoreClass = (score: number | undefined) => {
    if (score === undefined || score === null) return 'score-none';
    if (score >= 80) return 'score-high';
    if (score >= 65) return 'score-good';
    if (score >= 45) return 'score-medium';
    return 'score-low';
  };

  // Format deadline
  const formatDeadline = (deadlineStr: string | null) => {
    if (!deadlineStr) return null;
    const deadline = new Date(deadlineStr);
    const now = new Date();
    const diffDays = Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return { label: 'Deadline Passed', urgent: false, expired: true };
    if (diffDays <= 3) return { label: `Closes in ${diffDays}d!`, urgent: true, expired: false };
    if (diffDays <= 14) return { label: `Deadline: ${deadline.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`, urgent: false, expired: false };
    return { label: `Deadline: ${deadline.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`, urgent: false, expired: false };
  };

  const deadlineInfo = formatDeadline(job.applicationDeadline);

  return (
    <div
      className="card card-clickable"
      onClick={() => onSelect(job)}
      id={`job-card-${job.id}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '1rem',
      }}
    >
      {/* Header Row: Company, Title & Match Score */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '0.5rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                {job.company}
              </span>
              {job.isGovernment && (
                <span className="badge badge-govt" title="Official Government / PSU Opportunity">
                  🏛️ GOVT / PSU
                </span>
              )}
            </div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1.3 }}>
              {job.title}
            </h2>
          </div>

          {/* AI Match Score Badge */}
          {match ? (
            <div className={`score-badge score-badge-lg ${getScoreClass(match.overallScore)}`} title={`Claude Evaluation: ${match.verdict}`}>
              <div style={{ textAlign: 'center' }}>
                <div>{match.overallScore}%</div>
                <div style={{ fontSize: '0.55rem', fontWeight: 600, textTransform: 'uppercase' }}>
                  {match.verdict ? match.verdict.replace('_', ' ') : 'MATCH'}
                </div>
              </div>
            </div>
          ) : (
            <button
              className="btn btn-secondary btn-sm"
              style={{ fontSize: '0.75rem', padding: '0.4rem 0.6rem' }}
              onClick={(e) => {
                e.stopPropagation();
                onEvaluate(job.id);
              }}
              disabled={isEvaluating}
              title="Evaluate match against active resume"
            >
              {isEvaluating ? '⏳ ...' : '⚡ AI Match'}
            </button>
          )}
        </div>

        {/* Location & Tags Row */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', margin: '0.75rem 0' }}>
          {job.workArrangement && (
            <span className={`badge ${job.workArrangement === 'remote' ? 'badge-remote' : 'badge-onsite'}`}>
              {job.workArrangement === 'remote' ? '🌐 Remote' : job.workArrangement === 'hybrid' ? '🔄 Hybrid' : '📍 Onsite'}
            </span>
          )}

          {job.location && (
            <span className="badge badge-onsite" title={job.location}>
              📍 {job.location.split(',')[0]}
            </span>
          )}

          {job.isInternship && (
            <span className="badge badge-intern">
              🎓 Internship
            </span>
          )}

          {job.fresherEligible && (
            <span className="badge badge-fresher">
              🌱 Fresher Eligible
            </span>
          )}

          {deadlineInfo && (
            <span className={`badge ${deadlineInfo.urgent ? 'badge-deadline-urgent' : 'badge-onsite'}`}>
              ⏳ {deadlineInfo.label}
            </span>
          )}
        </div>

        {/* Quick Compensation / Stipend */}
        {(job.stipend || job.salaryMin) && (
          <div style={{ fontSize: '0.8rem', color: 'var(--score-high)', fontWeight: 600, marginBottom: '0.5rem' }}>
            💰 {job.stipend ? job.stipend : `${job.salaryCurrency || '$'}${job.salaryMin?.toLocaleString()}${job.salaryMax ? ` - ${job.salaryMax?.toLocaleString()}` : ''}`}
          </div>
        )}

        {/* Excerpt / Summary */}
        <p
          style={{
            fontSize: '0.85rem',
            color: 'var(--text-secondary)',
            lineHeight: 1.45,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {job.description || job.responsibilities || 'Official opportunity details available in full listing.'}
        </p>
      </div>

      {/* Footer Row: Sources discovered, Application status, actions */}
      <div
        style={{
          borderTop: '1px solid var(--border-subtle)',
          paddingTop: '0.75rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        {/* Consolidated Source Count */}
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          {job.sources && job.sources.length > 1 ? (
            <span title={job.sources.map(s => s.sourceName || s.sourceType).join(', ')}>
              🔗 Found across <strong style={{ color: 'var(--primary)' }}>{job.sources.length} sources</strong>
            </span>
          ) : (
            <span>
              🔗 {job.sources?.[0]?.sourceName || 'Direct Discovery'}
            </span>
          )}
        </div>

        {/* Card Action Buttons */}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {/* Quick Apply / Tracker toggle */}
          <button
            className={`btn btn-sm ${isApplied ? 'btn-success' : 'btn-secondary'}`}
            style={{ fontSize: '0.78rem' }}
            onClick={(e) => {
              e.stopPropagation();
              onQuickApplyToggle(job);
            }}
            id={`btn-apply-toggle-${job.id}`}
          >
            {isApplied ? '✓ Applied' : '+ Track'}
          </button>

          {/* External application URL button */}
          {job.applicationUrl && (
            <a
              href={job.applicationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
              style={{ fontSize: '0.78rem' }}
              onClick={(e) => e.stopPropagation()}
              id={`btn-apply-ext-${job.id}`}
            >
              Apply ↗
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
