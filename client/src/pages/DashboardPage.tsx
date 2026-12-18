import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api.ts';
import type { Job, JobFilters, Source } from '../types/index.ts';
import { StatsBanner } from '../components/stats/StatsBanner.tsx';
import { JobFiltersBar } from '../components/jobs/JobFiltersBar.tsx';
import { JobCard } from '../components/jobs/JobCard.tsx';
import { JobDetailModal } from '../components/jobs/JobDetailModal.tsx';
import { ScanModal } from '../components/scans/ScanModal.tsx';
import { QuickCheckPanel } from '../components/jobs/QuickCheckPanel.tsx';

interface DashboardPageProps {
  sources: Source[];
  isScanning: boolean;
  onTriggerScan: (sourceId?: string) => Promise<void>;
  showScanModal: boolean;
  onCloseScanModal: () => void;
  candidateName?: string;
  isMatching?: boolean;
  onBatchMatch?: () => Promise<void>;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  sources,
  isScanning,
  onTriggerScan,
  showScanModal,
  onCloseScanModal,
  candidateName,
  isMatching = false,
  onBatchMatch,
}) => {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [totalJobs, setTotalJobs] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLocalMatching, setIsLocalMatching] = useState<boolean>(false);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    internships: 0,
    government: 0,
    fresher: 0,
    withMatchScore: 0,
  });

  const [filters, setFilters] = useState<JobFilters>({
    query: '',
    category: 'all',
    workArrangement: 'all',
    matchStatus: 'all',
    minScore: 0,
    maxScore: 100,
    sortBy: 'discoveredAt',
    limit: 50,
    offset: 0,
  });

  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [evaluatingJobId, setEvaluatingJobId] = useState<string | null>(null);

  // Fetch jobs
  const fetchJobs = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await api.getJobs(filters);
      setJobs(res.jobs);
      setTotalJobs(res.total);
    } catch (err) {
      console.error('Failed to fetch jobs:', err);
    } finally {
      setIsLoading(false);
    }
  }, [filters]);

  // Fetch stats
  const fetchStats = async () => {
    try {
      const statsRes = await api.getJobStats();
      setStats(statsRes);
    } catch (err) {
      console.error('Failed to fetch stats:', err);
    }
  };

  useEffect(() => {
    fetchJobs();
    fetchStats();
  }, [fetchJobs]);

  const handleFilterChange = (newFilters: Partial<JobFilters>) => {
    setFilters((prev) => ({ ...prev, ...newFilters, offset: 0 }));
  };

  const handleResetFilters = () => {
    setFilters({
      query: '',
      category: 'all',
      workArrangement: 'all',
      matchStatus: 'all',
      minScore: 0,
      maxScore: 100,
      sortBy: 'discoveredAt',
      limit: 50,
      offset: 0,
    });
  };

  const handleMatchAllUnscored = async () => {
    setIsLocalMatching(true);
    try {
      const res = await api.evaluateBatch(undefined, 30);
      alert(res.message || 'Batch matching finished successfully!');
      await fetchJobs();
      await fetchStats();
    } catch (err: any) {
      alert(`Match failed: ${err.message}`);
    } finally {
      setIsLocalMatching(false);
    }
  };

  // Evaluate single job with Claude
  const handleEvaluateJob = async (jobId: string, force = false) => {
    setEvaluatingJobId(jobId);
    try {
      const res = await api.evaluateJob(jobId, force);
      // Update job in list and modal
      setJobs((prev) =>
        prev.map((j) => (j.id === jobId ? { ...j, matchResult: res.matchResult } : j))
      );
      if (selectedJob && selectedJob.id === jobId) {
        setSelectedJob((prev) => (prev ? { ...prev, matchResult: res.matchResult } : null));
      }
      fetchStats();
    } catch (err: any) {
      alert(`AI Match Evaluation Failed: ${err.message}`);
    } finally {
      setEvaluatingJobId(null);
    }
  };

  // Quick apply toggle
  const handleQuickApplyToggle = async (job: Job) => {
    const isApplied = job.application && job.application.status !== 'not_applied';
    const newStatus = isApplied ? 'not_applied' : 'applied';
    try {
      const res = await api.saveApplication({
        jobId: job.id,
        status: newStatus,
        applicationDate: newStatus === 'applied' ? new Date().toISOString() : undefined,
      });

      setJobs((prev) =>
        prev.map((j) => (j.id === job.id ? { ...j, application: res.application } : j))
      );
      if (selectedJob && selectedJob.id === job.id) {
        setSelectedJob((prev) => (prev ? { ...prev, application: res.application } : null));
      }
    } catch (err: any) {
      alert(`Failed to update application: ${err.message}`);
    }
  };

  // Update application from modal
  const handleUpdateApplication = async (data: {
    status: string;
    notes?: string;
    confirmationNumber?: string;
    nextFollowUp?: string;
  }) => {
    if (!selectedJob) return;
    const res = await api.saveApplication({
      jobId: selectedJob.id,
      ...data,
      applicationDate: data.status === 'applied' ? new Date().toISOString() : undefined,
    });

    setJobs((prev) =>
      prev.map((j) => (j.id === selectedJob.id ? { ...j, application: res.application } : j))
    );
    setSelectedJob((prev) => (prev ? { ...prev, application: res.application } : null));
  };

  return (
    <div className="page-container">
      {/* Top Welcome & Subtitle */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
          Consolidated Job Discovery & AI Matcher
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          Continuous multi-source aggregation, brutal AI resume scoring & graduate opportunity pipeline.
        </p>
      </div>

      {/* High Level Stats Banner */}
      <StatsBanner
        stats={stats}
        onSelectCategory={(cat) => handleFilterChange({ category: cat })}
      />

      {/* Decoupled Scraping & AI Matching Pipeline Action Banner */}
      <div
        className="card"
        style={{
          padding: '0.85rem 1.25rem',
          marginBottom: '1.25rem',
          background: 'linear-gradient(90deg, rgba(56, 189, 248, 0.08) 0%, rgba(139, 92, 246, 0.08) 100%)',
          borderColor: 'rgba(56, 189, 248, 0.25)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span style={{ fontSize: '1.5rem' }}>🎯</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-main)' }}>
              Decoupled Aggregation & Scoring Pipeline
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              1. <strong>Scrape All Sources</strong> collects every internet vacancy into your dashboard.
              &nbsp;•&nbsp;
              2. <strong>AI Matcher</strong> scores vacancies separately against <strong>{candidateName || 'Maria Alex Chakola'}</strong>'s active resume.
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => onTriggerScan()}
            disabled={isScanning}
            id="btn-scrape-all-banner"
            title="Scrape and aggregate all vacancies without scoring"
          >
            <span className={isScanning ? 'spinning' : ''}>🌐</span>
            <span>{isScanning ? 'Scraping Sources...' : 'Scrape All Sources'}</span>
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={onBatchMatch || handleMatchAllUnscored}
            disabled={isMatching || isLocalMatching}
            id="btn-match-all-banner"
            style={{ fontWeight: 700 }}
            title="Run AI scoring on discovered jobs against Maria's active resume"
          >
            <span className={isMatching || isLocalMatching ? 'spinning' : ''}>⚡</span>
            <span>{isMatching || isLocalMatching ? 'Matching Jobs...' : `Match All Jobs with ${candidateName ? candidateName.split(' ')[0] : 'Maria'}'s Resume`}</span>
          </button>
        </div>
      </div>

      {/* Quick Check: Career Link Scraper & Paste JD */}
      <QuickCheckPanel onJobsAdded={() => { fetchJobs(); fetchStats(); }} />

      {/* Unified 4-Primary Filters Bar */}
      <JobFiltersBar
        filters={filters}
        onFilterChange={handleFilterChange}
        onReset={handleResetFilters}
        totalResults={totalJobs}
      />

      {/* Jobs Grid or Loading / Empty State */}
      {isLoading ? (
        <div className="empty-state">
          <div className="spinning" style={{ fontSize: '2.5rem' }}>🔄</div>
          <div style={{ fontWeight: 600 }}>Filtering & Ranking Vacancies...</div>
        </div>
      ) : jobs.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🔍</div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>No Vacancies Match Your Criteria</h3>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '420px', fontSize: '0.875rem' }}>
            Try broadening your score range, switching the opportunity track, or trigger a new discovery scan across web sources.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button className="btn btn-secondary" onClick={handleResetFilters}>
              Reset Filters
            </button>
            <button className="btn btn-primary" onClick={() => onTriggerScan()}>
              🔄 Scan All Sources
            </button>
          </div>
        </div>
      ) : (
        <div className="grid-jobs">
          {jobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              onSelect={(j) => setSelectedJob(j)}
              onQuickApplyToggle={handleQuickApplyToggle}
              onEvaluate={handleEvaluateJob}
              isEvaluating={evaluatingJobId === job.id}
            />
          ))}
        </div>
      )}

      {/* Job Detail Modal */}
      {selectedJob && (
        <JobDetailModal
          job={selectedJob}
          onClose={() => setSelectedJob(null)}
          onUpdateApplication={handleUpdateApplication}
          onEvaluate={handleEvaluateJob}
          isEvaluating={evaluatingJobId === selectedJob.id}
        />
      )}

      {/* Scan Modal */}
      {showScanModal && (
        <ScanModal
          sources={sources}
          onClose={onCloseScanModal}
          onTriggerScan={onTriggerScan}
          isScanning={isScanning}
        />
      )}
    </div>
  );
};
