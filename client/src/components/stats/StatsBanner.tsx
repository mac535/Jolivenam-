import React from 'react';

interface StatsBannerProps {
  stats: {
    total: number;
    active: number;
    internships: number;
    government: number;
    fresher: number;
    withMatchScore: number;
  };
  onSelectCategory?: (category: 'all' | 'fresher' | 'internship' | 'government') => void;
}

export const StatsBanner: React.FC<StatsBannerProps> = ({ stats, onSelectCategory }) => {
  return (
    <div className="grid-stats">
      {/* Total Active Vacancies */}
      <div
        className="card card-clickable"
        style={{ padding: '1.25rem' }}
        onClick={() => onSelectCategory?.('all')}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              TOTAL OPPORTUNITIES
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.25rem' }}>
              {stats.total.toLocaleString()}
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', opacity: 0.8 }}>🎯</div>
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--primary)', marginTop: '0.5rem', fontWeight: 600 }}>
          {stats.active} Active Vacancies
        </div>
      </div>

      {/* Fresher & Graduate Roles */}
      <div
        className="card card-clickable"
        style={{ padding: '1.25rem' }}
        onClick={() => onSelectCategory?.('fresher')}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              FRESHER & ENTRY-LEVEL
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--score-high)', marginTop: '0.25rem' }}>
              {stats.fresher.toLocaleString()}
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', opacity: 0.8 }}>🌱</div>
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
          Final Year & 2024-2026 Batch Eligible
        </div>
      </div>

      {/* Internships */}
      <div
        className="card card-clickable"
        style={{ padding: '1.25rem' }}
        onClick={() => onSelectCategory?.('internship')}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              PAID INTERNSHIPS
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--badge-intern)', marginTop: '0.25rem' }}>
              {stats.internships.toLocaleString()}
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', opacity: 0.8 }}>⚡</div>
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
          Summer, Off-cycle & PPO Conversion
        </div>
      </div>

      {/* Government & Public Sector */}
      <div
        className="card card-clickable"
        style={{ padding: '1.25rem' }}
        onClick={() => onSelectCategory?.('government')}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              GOVERNMENT & PSU
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--badge-govt)', marginTop: '0.25rem' }}>
              {stats.government.toLocaleString()}
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', opacity: 0.8 }}>🏛️</div>
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
          Official IT Officer & Trainee Notifications
        </div>
      </div>
    </div>
  );
};
