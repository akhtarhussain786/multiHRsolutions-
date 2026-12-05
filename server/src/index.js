import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { closePdfBrowser } from './utils/pdfGenerator.js';

async function bootstrap() {
  await connectDB(env.mongodbUri);
  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[Server] Multi-Company HR API listening on http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    console.log('[Server] Shutting down gracefully...');
    server.close(async () => {
      await closePdfBrowser();
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
