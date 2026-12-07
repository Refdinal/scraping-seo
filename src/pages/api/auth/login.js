import bcrypt from 'bcryptjs';
import { getSql } from '../../../lib/db.js';
import { jsonResponse, setAuthCookies } from '../../../lib/auth.js';

export const prerender = false;

const attempts = new Map();

function allowedToAttempt(key) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now - entry.startedAt > 15 * 60 * 1000) {
    attempts.set(key, { startedAt: now, count: 1 });
    return true;
  }
  if (entry.count >= 10) return false;
  entry.count += 1;
  return true;
}

export async function POST(context) {
  const origin = context.request.headers.get('origin');
  if (origin && origin !== new URL(context.request.url).origin) return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403);
  try {
    const body = await context.request.json();
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    if (!email || !password || email.length > 254 || password.length > 1024) {
      return jsonResponse({ error: 'Email atau password tidak valid.' }, 400);
    }
    const ip = context.request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!allowedToAttempt(`${ip}:${email}`)) return jsonResponse({ error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' }, 429);
    const sql = getSql();
    const [admin] = await sql`SELECT id, email, password_hash FROM admins WHERE email = ${email} LIMIT 1`;
    const valid = admin && await bcrypt.compare(password, admin.password_hash);
    if (!valid) return jsonResponse({ error: 'Email atau password salah.' }, 401);
    attempts.delete(`${ip}:${email}`);
    await setAuthCookies(context.cookies, admin);
    return jsonResponse({ ok: true, email: admin.email });
  } catch (error) {
    console.error('Login failed:', error);
    return jsonResponse({ error: 'Login gagal. Periksa konfigurasi server.' }, 500);
  }
}
