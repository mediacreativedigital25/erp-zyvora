import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

let loaded = false;

export function loadAppEnv(): void {
  if (loaded) return;
  loaded = true;

  // 1. Load production env file first when NODE_ENV === 'production'
  if (process.env.NODE_ENV === 'production') {
    const prodEnv = path.join(ROOT_DIR, '.env.production');
    if (fs.existsSync(prodEnv)) {
      dotenv.config({ path: prodEnv });
    }
  }

  // 2. Load standard .env if present (never overrides already-set platform env vars)
  const localEnv = path.join(ROOT_DIR, '.env');
  if (fs.existsSync(localEnv)) {
    dotenv.config({ path: localEnv });
  }
}
