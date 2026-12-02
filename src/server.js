import app from './app.js';
import env, { validateEnv } from './config/env.js';
import { initFirebase, getDbMode } from './config/firebase.js';

async function startServer() {
  validateEnv();
  initFirebase();
  console.log(`[DB] Database initialized (mode: ${getDbMode()})`);

  const server = app.listen(env.port, () => {
    console.log(`Server listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    server.close(() => {
      console.log('HTTP server closed.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
