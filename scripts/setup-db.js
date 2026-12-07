import 'dotenv/config';
import { neon } from '@neondatabase/serverless';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL belum diatur.');

const sql = neon(databaseUrl);

await sql`CREATE TABLE IF NOT EXISTS admins (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;

await sql`CREATE TABLE IF NOT EXISTS refresh_tokens (
  id BIGSERIAL PRIMARY KEY,
  admin_id BIGINT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;

await sql`CREATE TABLE IF NOT EXISTS scrape_runs (
  id BIGSERIAL PRIMARY KEY,
  run_date DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Jakarta')::date,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'partial', 'failed')),
  domain TEXT NOT NULL,
  keywords TEXT[] NOT NULL,
  web_count INTEGER NOT NULL DEFAULT 0,
  image_count INTEGER NOT NULL DEFAULT 0,
  web_google_estimate BIGINT NOT NULL DEFAULT 0,
  error TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
)`;

await sql`CREATE INDEX IF NOT EXISTS scrape_runs_date_idx ON scrape_runs (run_date DESC, started_at DESC)`;

await sql`CREATE TABLE IF NOT EXISTS web_results (
  id BIGSERIAL PRIMARY KEY,
  run_id BIGINT NOT NULL REFERENCES scrape_runs(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  snippet TEXT NOT NULL DEFAULT '',
  position INTEGER,
  source TEXT,
  displayed_link TEXT,
  favicon TEXT,
  matched_keywords TEXT[] NOT NULL DEFAULT '{}',
  validation TEXT NOT NULL DEFAULT 'unreviewed' CHECK (validation IN ('unreviewed', 'valid', 'invalid')),
  reviewed_at TIMESTAMPTZ,
  raw JSONB NOT NULL DEFAULT '{}'::jsonb
)`;

await sql`CREATE INDEX IF NOT EXISTS web_results_run_idx ON web_results (run_id)`;
await sql`CREATE INDEX IF NOT EXISTS web_results_keywords_idx ON web_results USING GIN (matched_keywords)`;
await sql`ALTER TABLE web_results ADD COLUMN IF NOT EXISTS validation TEXT NOT NULL DEFAULT 'unreviewed'`;
await sql`ALTER TABLE web_results ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ`;
await sql`
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'web_results_run_url_key') THEN
      ALTER TABLE web_results ADD CONSTRAINT web_results_run_url_key UNIQUE (run_id, url);
    END IF;
  END $$
`;

await sql`CREATE TABLE IF NOT EXISTS image_results (
  id BIGSERIAL PRIMARY KEY,
  run_id BIGINT NOT NULL REFERENCES scrape_runs(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  thumbnail TEXT,
  source_url TEXT,
  source TEXT,
  position INTEGER,
  matched_keywords TEXT[] NOT NULL DEFAULT '{}',
  validation TEXT NOT NULL DEFAULT 'unreviewed' CHECK (validation IN ('unreviewed', 'valid', 'invalid')),
  reviewed_at TIMESTAMPTZ,
  raw JSONB NOT NULL DEFAULT '{}'::jsonb
)`;

await sql`CREATE INDEX IF NOT EXISTS image_results_run_idx ON image_results (run_id)`;
await sql`CREATE INDEX IF NOT EXISTS image_results_keywords_idx ON image_results USING GIN (matched_keywords)`;
await sql`ALTER TABLE image_results ADD COLUMN IF NOT EXISTS validation TEXT NOT NULL DEFAULT 'unreviewed'`;
await sql`ALTER TABLE image_results ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ`;
await sql`
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'image_results_run_image_key') THEN
      ALTER TABLE image_results ADD CONSTRAINT image_results_run_image_key UNIQUE (run_id, image_url);
    END IF;
  END $$
`;

console.log('Schema Neon berhasil disiapkan.');
