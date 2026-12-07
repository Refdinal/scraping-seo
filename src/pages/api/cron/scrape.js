import { jsonResponse, verifyCronRequest } from '../../../lib/auth.js';
import { runScrape } from '../../../lib/scrape.js';

export const prerender = false;
export const config = { maxDuration: 300 };

export async function GET(context) {
  if (!await verifyCronRequest(context.request)) return jsonResponse({ error: 'Unauthorized' }, 401);
  try {
    const result = await runScrape('vercel-cron');
    return jsonResponse(result, result.status === 'failed' ? 502 : 200);
  } catch (error) {
    console.error('Cron scrape failed:', error);
    return jsonResponse({ error: error.message || 'Cron scraping gagal.' }, 500);
  }
}
