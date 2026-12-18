import React from 'react';
import type { JobFilters } from '../../types/index.ts';

interface JobFiltersBarProps {
  filters: JobFilters;
  onFilterChange: (filters: Partial<JobFilters>) => void;
  onReset: () => void;
  totalResults: number;
}

export const JobFiltersBar: React.FC<JobFiltersBarProps> = ({
  filters,
  onFilterChange,
  onReset,
  totalResults,
}) => {
  return (
    <div
      className="card"
      style={{
        padding: '1.25rem',
        marginBottom: '1.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
      }}
    >
      {/* Search Input Row */}
      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: '1 1 300px', position: 'relative' }}>
          <input
            type="text"
            className="input"
            style={{ width: '100%', paddingLeft: '2.5rem' }}
            placeholder="Search by role, company, skills (e.g. React, Python, ISRO, AWS)..."
            value={filters.query || ''}
            onChange={(e) => onFilterChange({ query: e.target.value })}
            id="filter-search-input"
          />
          <span
            style={{
              position: 'absolute',
              left: '0.85rem',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          >
            🔍
          </span>
        </div>

        {/* Sort Dropdown */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <label className="label" htmlFor="filter-sort-select">Sort By:</label>
          <select
            id="filter-sort-select"
            className="select"
            value={filters.sortBy || 'discoveredAt'}
            onChange={(e) => onFilterChange({ sortBy: e.target.value as any })}
          >
            <option value="discoveredAt">Latest Discovered</option>
            <option value="posted_desc">Latest Posted</option>
            <option value="score_desc">Highest AI Match</option>
            <option value="deadline_asc">Upcoming Deadline</option>
            <option value="title_asc">Title A-Z</option>
          </select>
        </div>

        <button className="btn btn-secondary btn-sm" onClick={onReset} id="btn-reset-filters">
          <span>🔄</span> Reset
        </button>
      </div>

      {/* Primary Filters Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '1.25rem',
          paddingTop: '1rem',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        {/* Primary Filter 1: Opportunity Category */}
        <div className="input-group">
          <label className="label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>🎯 1. Opportunity Track</span>
            <span style={{ color: 'var(--primary)', fontWeight: 700 }}>
              {filters.category ? filters.category.toUpperCase() : 'ALL'}
            </span>
          </label>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'All' },
              { id: 'fresher', label: '🌱 Fresher / Grad' },
              { id: 'internship', label: '⚡ Internships' },
              { id: 'government', label: '🏛️ Govt & PSU' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`btn btn-sm ${
                  (filters.category || 'all') === cat.id ? 'btn-primary' : 'btn-secondary'
                }`}
                style={{ flex: '1 1 auto', fontSize: '0.78rem', padding: '0.4rem 0.6rem' }}
                onClick={() => onFilterChange({ category: cat.id as any })}
                id={`filter-cat-${cat.id}`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Primary Filter 2: Work Arrangement */}
        <div className="input-group">
          <label className="label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>🏢 2. Work Arrangement</span>
            <span style={{ color: 'var(--primary)', fontWeight: 700 }}>
              {filters.workArrangement ? filters.workArrangement.toUpperCase() : 'ALL'}
            </span>
          </label>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'All Modes' },
              { id: 'remote', label: '🌐 Remote' },
              { id: 'hybrid', label: '🔄 Hybrid' },
              { id: 'onsite', label: '📍 Onsite' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={`btn btn-sm ${
                  (filters.workArrangement || 'all') === mode.id ? 'btn-primary' : 'btn-secondary'
                }`}
                style={{ flex: '1 1 auto', fontSize: '0.78rem', padding: '0.4rem 0.6rem' }}
                onClick={() => onFilterChange({ workArrangement: mode.id as any })}
                id={`filter-mode-${mode.id}`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Primary Filter 3: Match Evaluation Status */}
        <div className="input-group">
          <label className="label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>⚡ 3. Match Pipeline</span>
            <span style={{ color: 'var(--primary)', fontWeight: 700 }}>
              {(filters.matchStatus || 'all').toUpperCase()}
            </span>
          </label>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'All Vacancies' },
              { id: 'matched', label: '⚡ Scored Fits' },
              { id: 'unmatched', label: '⏳ Unscored' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                className={`btn btn-sm ${
                  (filters.matchStatus || 'all') === st.id ? 'btn-primary' : 'btn-secondary'
                }`}
                style={{ flex: '1 1 auto', fontSize: '0.78rem', padding: '0.4rem 0.6rem' }}
                onClick={() => onFilterChange({ matchStatus: st.id as any })}
                id={`filter-status-${st.id}`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Primary Filter 4: Match Score Range Slider */}
        <div className="input-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label className="label">⚡ 4. AI Match Score Range</label>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.85rem',
                color: 'var(--score-high)',
                fontWeight: 700,
              }}
            >
              {filters.minScore || 0}% – {filters.maxScore ?? 100}%
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.25rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Min:</span>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              className="slider-track"
              value={filters.minScore || 0}
              onChange={(e) => onFilterChange({ minScore: Number(e.target.value) })}
              id="filter-min-score"
            />
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Max:</span>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              className="slider-track"
              value={filters.maxScore ?? 100}
              onChange={(e) => onFilterChange({ maxScore: Number(e.target.value) })}
              id="filter-max-score"
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            <span>0% (All Jobs)</span>
            <span>60% (Solid Fits)</span>
            <span>85%+ (Brutal Matches)</span>
          </div>
        </div>
      </div>

      {/* Status Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '0.825rem',
          color: 'var(--text-secondary)',
          borderTop: '1px solid var(--border-subtle)',
          paddingTop: '0.75rem',
        }}
      >
        <div>
          Showing <strong style={{ color: 'var(--text-main)' }}>{totalResults}</strong> vacancies
          {filters.query && <span> matching "{filters.query}"</span>}
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--score-high)' }}></span>
            80%+ Strong Match
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--score-medium)' }}></span>
            50-79% Good/Partial
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--score-low)' }}></span>
            &lt;50% Ineligible/Weak
          </span>
        </div>
      </div>
    </div>
  );
};
