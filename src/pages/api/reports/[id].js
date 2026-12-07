import { getSql } from '../../../lib/db.js';
import { jsonResponse, requireAdmin } from '../../../lib/auth.js';

export const prerender = false;

export async function GET(context) {
  const { response } = await requireAdmin(context);
  if (response) return response;
  const id = context.params.id;
  if (!/^\d+$/.test(id ?? '')) return jsonResponse({ error: 'ID snapshot tidak valid.' }, 400);
  const limit = Math.min(Math.max(Number(context.url.searchParams.get('limit')) || 250, 1), 1000);
  try {
    const sql = getSql();
    const [run] = await sql`SELECT * FROM scrape_runs WHERE id = ${id} LIMIT 1`;
    if (!run) return jsonResponse({ error: 'Snapshot tidak ditemukan.' }, 404);
    const webResults = await sql`
      SELECT id, title, url, snippet, position, source, displayed_link, favicon, matched_keywords, validation, raw
      FROM web_results WHERE run_id = ${id} ORDER BY position NULLS LAST, id LIMIT ${limit}
    `;
    const imageResults = await sql`
      SELECT id, title, image_url, thumbnail, source_url, source, position, matched_keywords, validation, raw
      FROM image_results WHERE run_id = ${id} ORDER BY position NULLS LAST, id LIMIT ${limit}
    `;
    return jsonResponse({ run, webResults, imageResults, truncated: run.web_count > limit || run.image_count > limit });
  } catch (error) {
    console.error('Snapshot detail query failed:', error);
    return jsonResponse({ error: 'Tidak dapat membaca detail snapshot.' }, 500);
  }
}

export async function DELETE(context) {
  const origin = context.request.headers.get('origin');
  if (origin && origin !== new URL(context.request.url).origin) return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403);
  const { response } = await requireAdmin(context);
  if (response) return response;
  const id = context.params.id;
  if (!/^\d+$/.test(id ?? '')) return jsonResponse({ error: 'ID snapshot tidak valid.' }, 400);
  try {
    const sql = getSql();
    const deleted = await sql`DELETE FROM scrape_runs WHERE id = ${id} RETURNING id`;
    if (!deleted.length) return jsonResponse({ error: 'Snapshot tidak ditemukan.' }, 404);
    return jsonResponse({ ok: true, id });
  } catch (error) {
    console.error('Snapshot delete failed:', error);
    return jsonResponse({ error: 'Snapshot gagal dihapus.' }, 500);
  }
}
