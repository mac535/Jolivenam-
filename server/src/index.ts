import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { config } from './utils/config.js';
import { logger } from './utils/logger.js';
import { initializeDatabase } from './db/index.js';
import { errorHandler } from './middleware/error.js';
import { initializeScheduler } from './services/scheduler.js';

import jobsRouter from './routes/jobs.js';
import resumeRouter from './routes/resume.js';
import applicationsRouter from './routes/applications.js';
import sourcesRouter from './routes/sources.js';
import settingsRouter from './routes/settings.js';
import matchingRouter from './routes/matching.js';

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Middleware
const allowedOrigins = config.corsOrigin
  ? config.corsOrigin.split(',').map(o => o.trim()).filter(Boolean)
  : ['http://localhost:5173', 'http://localhost:3000'];
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, _res, next) => {
  logger.debug(`${req.method} ${req.path}`);
  next();
});

// Initialize database
initializeDatabase();

// API Routes
app.use('/api/jobs', jobsRouter);
app.use('/api/resume', resumeRouter);
app.use('/api/applications', applicationsRouter);
app.use('/api/sources', sourcesRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/matching', matchingRouter);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Serve built React frontend in production
const clientDistDir = path.resolve(__dirname, '../../client/dist');
if (config.nodeEnv === 'production' && fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get(/^\/(?!api).*/, (_req, res) => {
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

// Error handler
app.use(errorHandler);

// Start server
app.listen(config.port, () => {
  logger.info(`Server running on port ${config.port}`);
  logger.info(`Environment: ${config.nodeEnv}`);

  // Initialize scheduled scanning
  initializeScheduler();
});

export default app;
