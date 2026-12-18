import { Router, Request, Response } from 'express';
import { db } from '../db/index.js';
import { sources, scans, settings, apiUsage } from '../db/schema.js';
import { eq, desc, sql } from 'drizzle-orm';
import { asyncHandler } from '../middleware/error.js';
import { discoveryManager } from '../services/discovery/manager.js';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

// GET /api/sources — List all configured sources
router.get('/', asyncHandler(async (_req: Request, res: Response) => {
  const allSources = db.select().from(sources).all();
  res.json(allSources);
}));

// PUT /api/sources/:id — Update source config
router.put('/:id', asyncHandler(async (req: Request, res: Response) => {
  const { enabled, config: sourceConfig, name } = req.body;
  const now = new Date().toISOString();

  const sourceId = String(req.params.id);
  const source = db.select().from(sources).where(eq(sources.id, sourceId)).get();
  if (!source) {
    res.status(404).json({ error: 'Source not found' });
    return;
  }

  const updates: Record<string, any> = {};
  if (enabled !== undefined) updates.enabled = enabled;
  if (sourceConfig !== undefined) updates.config = typeof sourceConfig === 'string' ? sourceConfig : JSON.stringify(sourceConfig);
  if (name !== undefined) updates.name = name;

  db.update(sources).set(updates).where(eq(sources.id, sourceId)).run();

  res.json({ success: true });
}));

// POST /api/sources/scan — Trigger a manual scan
router.post('/scan', asyncHandler(async (req: Request, res: Response) => {
  const { sourceId } = req.body;

  // Check if a scan is already running
  const running = db.select().from(scans)
    .where(eq(scans.status, 'running'))
    .get();

  if (running) {
    res.status(409).json({ error: 'A scan is already in progress', scanId: running.id });
    return;
  }

  // Start scan in background
  const scanId = uuidv4();
  discoveryManager.startScan(scanId, sourceId || null);

  res.json({ scanId, message: 'Scan started', status: 'running' });
}));

// GET /api/sources/scan/status — Get current scan status
router.get('/scan/status', asyncHandler(async (_req: Request, res: Response) => {
  const latestScan = db.select().from(scans)
    .orderBy(desc(scans.startedAt))
    .limit(1)
    .get();

  res.json(latestScan || { status: 'idle' });
}));

// GET /api/sources/scans — Get scan history
router.get('/scans', asyncHandler(async (req: Request, res: Response) => {
  const { limit = '20' } = req.query;
  const scanHistory = db.select().from(scans)
    .orderBy(desc(scans.startedAt))
    .limit(parseInt(limit as string, 10))
    .all();

  res.json(scanHistory);
}));

export default router;
