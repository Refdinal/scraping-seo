import { getSql } from '../../../../lib/db.js';
import { jsonResponse, requireAdmin } from '../../../../lib/auth.js';

export const prerender = false;

export async function DELETE(context) {
  const origin = context.request.headers.get('origin');
  if (origin && origin !== new URL(context.request.url).origin) return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403);
  const { response } = await requireAdmin(context);
  if (response) return response;
  const id = context.params.id;
  if (!/^\d+$/.test(id ?? '')) return jsonResponse({ error: 'ID hasil tidak valid.' }, 400);
  try {
    const sql = getSql();
    const deleted = await sql`DELETE FROM image_results WHERE id = ${id} RETURNING run_id`;
    if (!deleted.length) return jsonResponse({ error: 'Hasil tidak ditemukan.' }, 404);
    await sql`
      UPDATE scrape_runs sr
      SET image_count = (SELECT COUNT(*) FROM image_results WHERE run_id = sr.id)
      WHERE sr.id = ${deleted[0].run_id}
    `;
    return jsonResponse({ ok: true, id, runId: deleted[0].run_id });
  } catch (error) {
    console.error('Delete image result failed:', error);
    return jsonResponse({ error: 'Hasil gagal dihapus.' }, 500);
  }
}
