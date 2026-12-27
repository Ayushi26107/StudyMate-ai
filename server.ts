import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import coreRouter from './server/routes/core.ts';
import expansionRouter from './server/routes/expansion.ts';
import studioRouter from './server/routes/studio.ts';
import adminRouter from './server/routes/admin.ts';
import { getLLMStatus } from './server/llm.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '5mb' }));

  app.get('/health', (_req, res) => {
    res.json({
      status: 'healthy',
      app: process.env.APP_NAME || 'StudyMate AI',
      environment: process.env.APP_ENV || 'development',
      llm: getLLMStatus(),
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'healthy',
      app: process.env.APP_NAME || 'StudyMate AI',
      environment: process.env.APP_ENV || 'development',
      llm: getLLMStatus(),
    });
  });

  app.use('/api', coreRouter);
  app.use('/api', expansionRouter);
  app.use('/api', studioRouter);
  app.use('/api', adminRouter);

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ detail: 'API endpoint not found.' });
  });

  // Global error handler
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error.';
    res.status(500).json({ detail: message });
  });

  const distPath = path.resolve(__dirname, 'dist');
  if (isProduction && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      root: path.resolve(__dirname, 'frontend'),
      configFile: path.resolve(__dirname, 'vite.config.ts'),
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StudyMate AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
