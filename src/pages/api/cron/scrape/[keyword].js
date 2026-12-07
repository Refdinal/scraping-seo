import { jsonResponse, verifyCronRequest } from '../../../../lib/auth.js';
import { KEYWORDS, runScrape } from '../../../../lib/scrape.js';

export const prerender = false;
export const config = { maxDuration: 60 };

export async function GET(context) {
  if (!await verifyCronRequest(context.request)) return jsonResponse({ error: 'Unauthorized' }, 401);
  const keyword = context.params.keyword;
  if (!KEYWORDS.includes(keyword)) return jsonResponse({ error: 'Keyword tidak dikenal.' }, 404);
  try {
    const result = await runScrape(`vercel-cron:${keyword}`, [keyword]);
    return jsonResponse({ ...result, keyword }, result.status === 'failed' ? 502 : 200);
  } catch (error) {
    console.error(`Cron scrape (${keyword}) failed:`, error);
    return jsonResponse({ error: error.message || 'Cron scraping gagal.' }, 500);
  }
}
