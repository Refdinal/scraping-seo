import { jsonResponse, requireAdmin } from '../../lib/auth.js';
import { runScrape } from '../../lib/scrape.js';

export const prerender = false;
export const config = { maxDuration: 300 };

export async function POST(context) {
  const origin = context.request.headers.get('origin');
  if (origin && origin !== new URL(context.request.url).origin) return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403);
  const { response } = await requireAdmin(context);
  if (response) return response;

  let keywords;
  try {
    const body = await context.request.json().catch(() => ({}));
    if (Array.isArray(body.keywords) && body.keywords.length) keywords = body.keywords;
  } catch {
    keywords = undefined;
  }

  try {
    const result = await runScrape('admin', keywords);
    return jsonResponse(result, result.status === 'failed' ? 502 : 200);
  } catch (error) {
    console.error('Manual scrape failed:', error);
    return jsonResponse({ error: error.message || 'Scraping gagal.' }, 500);
  }
}
