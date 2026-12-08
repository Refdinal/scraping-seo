import { getSql } from '../../../lib/db.js';
import { jsonResponse, requireAdmin } from '../../../lib/auth.js';

export const prerender = false;

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

export async function GET(context) {
  const { response } = await requireAdmin(context);
  if (response) return response;

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const fromParam = context.url.searchParams.get('from') || today;
  const toParam = context.url.searchParams.get('to') || today;
  if (!validDate(fromParam) || !validDate(toParam) || fromParam > toParam) {
    return jsonResponse({ error: 'Rentang tanggal tidak valid.' }, 400);
  }
    const from = fromParam;
    const through = toParam;
  try {
    const sql = getSql();
    const runs = await sql`
      SELECT sr.id, sr.run_date, sr.started_at, sr.completed_at, sr.status, sr.domain, sr.keywords,
             sr.web_count, sr.image_count, sr.web_google_estimate, sr.error
      FROM scrape_runs sr
      WHERE sr.run_date >= ${from}::date AND sr.run_date <= ${through}::date
      ORDER BY sr.started_at DESC
      LIMIT 200
    `;

    const [totals] = await sql`
      SELECT COUNT(*)::int AS run_count,
             COALESCE(SUM(web_count), 0)::int AS web_count,
             COALESCE(SUM(image_count), 0)::int AS image_count,
             COALESCE(SUM(web_google_estimate), 0)::bigint AS web_google_estimate
      FROM scrape_runs
      WHERE run_date >= ${from}::date AND run_date <= ${through}::date
    `;

    const daily = await sql`
      SELECT run_date,
             COALESCE(SUM(web_count), 0)::int AS web_count,
             COALESCE(SUM(image_count), 0)::int AS image_count
      FROM scrape_runs
      WHERE run_date >= ${from}::date AND run_date <= ${through}::date
      GROUP BY run_date
      ORDER BY run_date
    `;

    const byKeyword = await sql`
      SELECT keyword, COUNT(*)::int AS count
      FROM (
        SELECT unnest(wr.matched_keywords) AS keyword
        FROM web_results wr JOIN scrape_runs sr ON sr.id = wr.run_id
        WHERE sr.run_date >= ${from}::date AND sr.run_date <= ${through}::date
        UNION ALL
        SELECT unnest(ir.matched_keywords) AS keyword
        FROM image_results ir JOIN scrape_runs sr ON sr.id = ir.run_id
        WHERE sr.run_date >= ${from}::date AND sr.run_date <= ${through}::date
      ) grouped
      GROUP BY keyword
    `;
    return jsonResponse({ from: fromParam, to: toParam, totals, daily, byKeyword, runs });
  } catch (error) {
    console.error('Reports query failed:', error);
    return jsonResponse({ error: 'Tidak dapat membaca laporan dari database.' }, 500);
  }
}
