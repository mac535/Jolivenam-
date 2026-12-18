import cron from 'node-cron';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/index.js';
import { settings } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { discoveryManager } from './discovery/manager.js';
import { logger } from '../utils/logger.js';

let scheduledTask: cron.ScheduledTask | null = null;

export function initializeScheduler() {
  const intervalSetting = db.select().from(settings).where(eq(settings.key, 'scan_interval_minutes')).get();
  const autoScanSetting = db.select().from(settings).where(eq(settings.key, 'auto_scan_enabled')).get();

  const interval = parseInt(intervalSetting?.value || '60', 10);
  const autoScan = autoScanSetting?.value !== 'false';

  if (!autoScan) {
    logger.info('Auto-scan is disabled');
    return;
  }

  // Convert minutes to cron expression
  const cronExpression = interval >= 60
    ? `0 */${Math.floor(interval / 60)} * * *` // Every N hours
    : `*/${interval} * * * *`; // Every N minutes

  logger.info(`Scheduling auto-scan: every ${interval} minutes (${cronExpression})`);

  scheduledTask = cron.schedule(cronExpression, async () => {
    if (discoveryManager.isScanning()) {
      logger.info('Skipping scheduled scan — another scan is in progress');
      return;
    }

    logger.info('Starting scheduled scan...');
    const scanId = uuidv4();
    await discoveryManager.startScan(scanId, null);
  });
}

export function stopScheduler() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    logger.info('Scheduler stopped');
  }
}

export function restartScheduler() {
  stopScheduler();
  initializeScheduler();
}

export function getNextScanTime(): string | null {
  // Approximate: return the next interval based on current time
  const intervalSetting = db.select().from(settings).where(eq(settings.key, 'scan_interval_minutes')).get();
  const interval = parseInt(intervalSetting?.value || '60', 10);
  return new Date(Date.now() + interval * 60 * 1000).toISOString();
}
