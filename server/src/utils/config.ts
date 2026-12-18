import dotenv from 'dotenv';
dotenv.config({ path: '../.env' });

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  // Database
  databasePath: process.env.DATABASE_PATH || './data/jobhunter.db',

  // Anthropic Claude
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  claudeModel: process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514',

  // OpenRouter (recommended for high-accuracy multi-model matching)
  openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
  openrouterModel: process.env.OPENROUTER_MODEL || 'deepseek/deepseek-chat',
  openrouterFallbackModel: process.env.OPENROUTER_FALLBACK_MODEL || 'openai/gpt-4o-mini',

  // CORS
  corsOrigin: process.env.CORS_ORIGIN || '',

  // Google Custom Search
  googleSearchApiKey: process.env.GOOGLE_SEARCH_API_KEY || '',
  googleSearchEngineId: process.env.GOOGLE_SEARCH_ENGINE_ID || '',

  // Discovery
  scanIntervalMinutes: parseInt(process.env.SCAN_INTERVAL_MINUTES || '60', 10),
  maxAiEvaluationsPerScan: parseInt(process.env.MAX_AI_EVALUATIONS_PER_SCAN || '50', 10),
  dailyAiEvaluationLimit: parseInt(process.env.DAILY_AI_EVALUATION_LIMIT || '200', 10),

  // Uploads
  uploadDir: process.env.UPLOAD_DIR || './uploads',
  maxFileSize: 10 * 1024 * 1024, // 10MB
};
