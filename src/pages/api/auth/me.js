import { getAdminFromCookies, jsonResponse, refreshSession } from '../../../lib/auth.js';

export const prerender = false;

export async function GET(context) {
  try {
    const admin = await getAdminFromCookies(context.cookies) ?? await refreshSession(context.cookies);
    if (!admin) return jsonResponse({ error: 'Unauthorized' }, 401);
    return jsonResponse({ email: admin.email });
  } catch {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }
}
