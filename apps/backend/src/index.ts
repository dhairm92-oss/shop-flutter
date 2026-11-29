import path from 'path';
import dotenv from 'dotenv';

// Load environment variables from apps/backend/.env (REQ-011)
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

import { app } from './app';
import { bootstrapAdmin } from './core/bootstrap';

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 4000;

async function startServer(): Promise<void> {
  await bootstrapAdmin();

  app.listen(PORT, () => {
    console.log(`Fashion Store backend listening on port ${PORT}`);
  });
}

startServer().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
