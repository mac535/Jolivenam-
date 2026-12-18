import { Router, Request, Response } from 'express';
import { db } from '../db/index.js';
import { settings, apiUsage } from '../db/schema.js';
import { eq, desc, sql, gte } from 'drizzle-orm';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

// GET /api/settings — Get all settings
router.get('/', asyncHandler(async (_req: Request, res: Response) => {
  const allSettings = db.select().from(settings).all();
  const settingsMap: Record<string, string> = {};
  allSettings.forEach(s => { settingsMap[s.key] = s.value; });
  res.json(settingsMap);
}));

// PUT /api/settings — Update settings
router.put('/', asyncHandler(async (req: Request, res: Response) => {
  const updates = req.body;
  const now = new Date().toISOString();

  for (const [key, value] of Object.entries(updates)) {
    const existing = db.select().from(settings).where(eq(settings.key, key)).get();
    if (existing) {
      db.update(settings).set({ value: String(value), updatedAt: now }).where(eq(settings.key, key)).run();
    } else {
      db.insert(settings).values({ key, value: String(value), updatedAt: now }).run();
    }
  }

  res.json({ success: true });
}));

// GET /api/settings/usage — Get API usage summary
router.get('/usage', asyncHandler(async (_req: Request, res: Response) => {
  const today = new Date().toISOString().split('T')[0];

  const todayUsage = db.select({
    provider: apiUsage.provider,
    totalTokensIn: sql<number>`SUM(${apiUsage.tokensIn})`,
    totalTokensOut: sql<number>`SUM(${apiUsage.tokensOut})`,
    totalCost: sql<number>`SUM(${apiUsage.estimatedCost})`,
    count: sql<number>`COUNT(*)`,
  })
    .from(apiUsage)
    .where(gte(apiUsage.createdAt, today))
    .groupBy(apiUsage.provider)
    .all();

  const allTimeUsage = db.select({
    provider: apiUsage.provider,
    totalTokensIn: sql<number>`SUM(${apiUsage.tokensIn})`,
    totalTokensOut: sql<number>`SUM(${apiUsage.tokensOut})`,
    totalCost: sql<number>`SUM(${apiUsage.estimatedCost})`,
    count: sql<number>`COUNT(*)`,
  })
    .from(apiUsage)
    .groupBy(apiUsage.provider)
    .all();

  // Recent usage log
  const recentUsage = db.select()
    .from(apiUsage)
    .orderBy(desc(apiUsage.createdAt))
    .limit(50)
    .all();

  res.json({ today: todayUsage, allTime: allTimeUsage, recent: recentUsage });
}));

export default router;
