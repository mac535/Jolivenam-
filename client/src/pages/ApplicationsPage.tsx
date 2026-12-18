import React, { useState, useEffect } from 'react';
import { api } from '../services/api.ts';
import type { Application, Job } from '../types/index.ts';
import { JobDetailModal } from '../components/jobs/JobDetailModal.tsx';

export const ApplicationsPage: React.FC = () => {
  const [applications, setApplications] = useState<Application[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [stats, setStats] = useState({
    total: 0,
    applied: 0,
    screening: 0,
    interviewing: 0,
    offer: 0,
    rejected: 0,
  });

  const fetchApplications = async () => {
    setIsLoading(true);
    try {
      const [appsData, statsData] = await Promise.all([
        api.getApplications(),
        api.getApplicationStats(),
      ]);
      setApplications(appsData);
      setStats(statsData);
    } catch (err) {
      console.error('Failed to fetch applications:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchApplications();
  }, []);

  const handleStatusChange = async (appId: string, newStatus: string) => {
    try {
      await api.updateApplicationStatus(appId, newStatus);
      fetchApplications();
    } catch (err: any) {
      alert(`Failed to update application status: ${err.message}`);
    }
  };

  const handleUpdateModalApp = async (data: {
    status: string;
    notes?: string;
    confirmationNumber?: string;
    nextFollowUp?: string;
  }) => {
    if (!selectedJob) return;
    await api.saveApplication({
      jobId: selectedJob.id,
      ...data,
      applicationDate: data.status === 'applied' ? new Date().toISOString() : undefined,
    });
    fetchApplications();
    // Update local selected job
    const updated = await api.getJob(selectedJob.id);
    setSelectedJob(updated);
  };

  const filteredApps = applications.filter((app) => {
    if (selectedStatus === 'all') return true;
    return app.status === selectedStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'applied':
        return 'var(--primary)';
      case 'screening':
        return 'var(--accent-purple)';
      case 'interviewing':
        return 'var(--score-medium)';
      case 'offer':
        return 'var(--score-high)';
      case 'rejected':
        return 'var(--score-low)';
      default:
        return 'var(--text-muted)';
    }
  };

  return (
    <div className="page-container">
      {/* Title */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
          Application Pipeline & Tracker
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          Manage your job application pipeline from initial submission to screening, interviews, and offers.
        </p>
      </div>

      {/* Pipeline Status Cards */}
      <div className="grid-stats" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
        <div
          className={`card card-clickable ${selectedStatus === 'all' ? 'active' : ''}`}
          style={{ padding: '1rem', borderLeft: '4px solid var(--text-main)' }}
          onClick={() => setSelectedStatus('all')}
        >
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>ALL TRACKED</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)' }}>{stats.total}</div>
        </div>

        <div
          className={`card card-clickable ${selectedStatus === 'applied' ? 'active' : ''}`}
          style={{ padding: '1rem', borderLeft: '4px solid var(--primary)' }}
          onClick={() => setSelectedStatus('applied')}
        >
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>APPLIED</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--primary)' }}>{stats.applied}</div>
        </div>

        <div
          className={`card card-clickable ${selectedStatus === 'screening' ? 'active' : ''}`}
          style={{ padding: '1rem', borderLeft: '4px solid var(--accent-purple)' }}
          onClick={() => setSelectedStatus('screening')}
        >
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>OA / SCREENING</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--accent-purple)' }}>{stats.screening}</div>
        </div>

        <div
          className={`card card-clickable ${selectedStatus === 'interviewing' ? 'active' : ''}`}
          style={{ padding: '1rem', borderLeft: '4px solid var(--score-medium)' }}
          onClick={() => setSelectedStatus('interviewing')}
        >
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>INTERVIEWING</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--score-medium)' }}>{stats.interviewing}</div>
        </div>

        <div
          className={`card card-clickable ${selectedStatus === 'offer' ? 'active' : ''}`}
          style={{ padding: '1rem', borderLeft: '4px solid var(--score-high)' }}
          onClick={() => setSelectedStatus('offer')}
        >
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>OFFERS 🎉</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--score-high)' }}>{stats.offer}</div>
        </div>

        <div
          className={`card card-clickable ${selectedStatus === 'rejected' ? 'active' : ''}`}
          style={{ padding: '1rem', borderLeft: '4px solid var(--score-low)' }}
          onClick={() => setSelectedStatus('rejected')}
        >
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>REJECTED</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--score-low)' }}>{stats.rejected}</div>
        </div>
      </div>

      {/* Applications List */}
      {isLoading ? (
        <div className="empty-state">
          <div className="spinning" style={{ fontSize: '2rem' }}>🔄</div>
          <div>Loading Applications...</div>
        </div>
      ) : filteredApps.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📭</div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>No Applications in this Stage</h3>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '400px', fontSize: '0.875rem' }}>
            Go to the Jobs Dashboard and click "+ Track" or "Apply" on any vacancy to add it to your pipeline.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {filteredApps.map((app) => (
            <div
              key={app.id}
              className="card"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '1.25rem',
                flexWrap: 'wrap',
                gap: '1rem',
              }}
            >
              {/* Left Column: Job Info */}
              <div style={{ flex: '1 1 350px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    {app.job?.company || 'Company'}
                  </span>
                  {app.job?.isGovernment && <span className="badge badge-govt">Govt/PSU</span>}
                  {app.job?.isInternship && <span className="badge badge-intern">Intern</span>}
                </div>

                <h3
                  style={{
                    fontSize: '1.1rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    color: 'var(--text-main)',
                  }}
                  onClick={() => app.job && setSelectedJob(app.job)}
                >
                  {app.job?.title || 'Job Title'} ↗
                </h3>

                <div style={{ display: 'flex', gap: '1rem', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                  <span>📍 {app.job?.location || 'Remote'}</span>
                  {app.applicationDate && (
                    <span>📅 Applied: {new Date(app.applicationDate).toLocaleDateString()}</span>
                  )}
                  {app.confirmationNumber && (
                    <span>🔖 Ref: #{app.confirmationNumber}</span>
                  )}
                  {app.nextFollowUp && (
                    <span style={{ color: 'var(--score-medium)' }}>
                      ⏰ Follow-up: {new Date(app.nextFollowUp).toLocaleDateString()}
                    </span>
                  )}
                </div>

                {app.notes && (
                  <div
                    style={{
                      marginTop: '0.5rem',
                      fontSize: '0.8rem',
                      color: 'var(--text-secondary)',
                      background: 'rgba(255, 255, 255, 0.03)',
                      padding: '0.4rem 0.75rem',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    📝 <em>{app.notes}</em>
                  </div>
                )}
              </div>

              {/* Right Column: Status & Actions */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div className="input-group" style={{ minWidth: '170px' }}>
                  <label className="label" style={{ fontSize: '0.7rem' }}>Current Stage</label>
                  <select
                    className="select"
                    value={app.status}
                    onChange={(e) => handleStatusChange(app.id, e.target.value)}
                    style={{
                      borderColor: getStatusColor(app.status),
                      fontWeight: 600,
                      fontSize: '0.825rem',
                    }}
                  >
                    <option value="not_applied">Saved (Not Applied)</option>
                    <option value="applied">Applied</option>
                    <option value="screening">OA / Screening</option>
                    <option value="interviewing">Interviewing</option>
                    <option value="offer">Offer 🎉</option>
                    <option value="rejected">Rejected</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => app.job && setSelectedJob(app.job)}
                >
                  View Details
                </button>

                {app.job?.applicationUrl && (
                  <a
                    href={app.job.applicationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary btn-sm"
                  >
                    Portal ↗
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {selectedJob && (
        <JobDetailModal
          job={selectedJob}
          onClose={() => setSelectedJob(null)}
          onUpdateApplication={handleUpdateModalApp}
          onEvaluate={async (id) => {
            const res = await api.evaluateJob(id, true);
            setSelectedJob((prev) => (prev ? { ...prev, matchResult: res.matchResult } : null));
            fetchApplications();
          }}
        />
      )}
    </div>
  );
};
