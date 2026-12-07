import { clearAuthCookies, jsonResponse, refreshSession } from '../../../lib/auth.js';

export const prerender = false;

export async function POST(context) {
  const origin = context.request.headers.get('origin');
  if (origin && origin !== new URL(context.request.url).origin) return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403);
  try {
    const admin = await refreshSession(context.cookies);
    if (!admin) {
      clearAuthCookies(context.cookies);
      return jsonResponse({ error: 'Sesi berakhir. Silakan login kembali.' }, 401);
    }
    return jsonResponse({ ok: true, email: admin.email });
  } catch (error) {
    console.error('Refresh failed:', error);
    clearAuthCookies(context.cookies);
    return jsonResponse({ error: 'Tidak dapat memperpanjang sesi.' }, 401);
  }
}
