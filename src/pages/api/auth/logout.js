import { clearAuthCookies, getAdminFromCookies, jsonResponse } from '../../../lib/auth.js';
import { getSql } from '../../../lib/db.js';
import { createHash } from 'node:crypto';

export const prerender = false;

export async function POST(context) {
  const origin = context.request.headers.get('origin');
  if (origin && origin !== new URL(context.request.url).origin) return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403);
  const admin = await getAdminFromCookies(context.cookies);
  const token = context.cookies.get('monitor_refresh')?.value;
  if (admin && token) {
    try {
      const tokenHash = createHash('sha256').update(token).digest('hex');
      const sql = getSql();
      await sql`DELETE FROM refresh_tokens WHERE token_hash = ${tokenHash}`;
    } catch (error) {
      console.error('Could not revoke refresh token:', error);
    }
  }
  clearAuthCookies(context.cookies);
  return jsonResponse({ ok: true });
}
