import { neon } from '@neondatabase/serverless';

let client;

export function getSql() {
  const connectionString = import.meta.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL belum dikonfigurasi.');
  client ??= neon(connectionString);
  return client;
}
