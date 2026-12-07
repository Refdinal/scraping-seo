import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { neon } from '@neondatabase/serverless';

const { DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!DATABASE_URL || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  throw new Error('Isi DATABASE_URL, ADMIN_EMAIL, dan ADMIN_PASSWORD terlebih dahulu.');
}
if (ADMIN_PASSWORD.length < 12) throw new Error('ADMIN_PASSWORD harus minimal 12 karakter.');

const sql = neon(DATABASE_URL);
const normalizedEmail = ADMIN_EMAIL.trim().toLowerCase();
const existing = await sql`SELECT id FROM admins WHERE email = ${normalizedEmail} LIMIT 1`;
if (existing.length) {
  console.log(`Admin ${normalizedEmail} sudah ada; tidak ada perubahan.`);
} else {
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  await sql`INSERT INTO admins (email, password_hash) VALUES (${normalizedEmail}, ${passwordHash})`;
  console.log(`Admin ${normalizedEmail} berhasil dibuat.`);
}
