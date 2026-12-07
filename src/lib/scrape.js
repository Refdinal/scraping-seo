import { getSql } from "./db.js";

export const DOMAIN = "padang.go.id";
export const KEYWORDS = ["slot", "gacor", "maxwin", "toto", "aborsi"];

function resolveGoogleUrl(url) {
  try {
    const parsed = new URL(url);
    if (!["google.com", "www.google.com"].includes(parsed.hostname) || parsed.pathname !== "/goto") return url;
    const target = parsed.searchParams.get("url");
    return target?.startsWith("http://") || target?.startsWith("https://") ? target : url;
  } catch {
    return url;
  }
}

async function searchSerpApi(engine, query, extra = {}) {
  const key = import.meta.env.SERPAPI_KEY;
  if (!key) throw new Error("SERPAPI_KEY belum dikonfigurasi.");
  const params = new URLSearchParams({ engine, q: query, gl: "id", hl: "id", api_key: key, ...extra });
  const response = await fetch(`https://serpapi.com/search.json?${params}`, { signal: AbortSignal.timeout(35_000) });
  const data = await response.json();
  if (!response.ok || data.error) throw new Error(data.error || `SerpApi merespons HTTP ${response.status}`);
  return data;
}

async function insertInChunks(sql, runId, rows, kind) {
  for (let start = 0; start < rows.length; start += 25) {
    const chunk = rows.slice(start, start + 25);
    await sql.transaction(
      chunk.map((row) =>
        kind === "web"
          ? sql`
          INSERT INTO web_results (run_id, title, url, snippet, position, source, displayed_link, favicon, matched_keywords, raw)
          VALUES (${runId}, ${row.title}, ${row.url}, ${row.snippet}, ${row.position}, ${row.source}, ${row.displayed_link}, ${row.favicon}, ${row.matched_keywords}, ${JSON.stringify(row.raw)}::jsonb)
          ON CONFLICT DO NOTHING
        `
          : sql`
          INSERT INTO image_results (run_id, title, image_url, thumbnail, source_url, source, position, matched_keywords, raw)
          VALUES (${runId}, ${row.title}, ${row.image_url}, ${row.thumbnail}, ${row.source_url}, ${row.source}, ${row.position}, ${row.matched_keywords}, ${JSON.stringify(row.raw)}::jsonb)
          ON CONFLICT DO NOTHING
        `,
      ),
    );
  }
}

/**
 * Find or create today's snapshot (WIB date). Used so keyword-by-keyword scraping
 * appends to the same daily report instead of creating many snapshots.
 */
async function getOrCreateDailyRun(sql, triggeredBy) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const existing = await sql`
    SELECT id FROM scrape_runs
    WHERE run_date = ${today}::date AND domain = ${DOMAIN}
    ORDER BY started_at DESC
    LIMIT 1
  `;
  if (existing.length) return { id: existing[0].id, created: false };
  const [run] = await sql`
    INSERT INTO scrape_runs (run_date, domain, keywords, metadata, status)
    VALUES (${today}::date, ${DOMAIN}, ${KEYWORDS}, ${JSON.stringify({ triggeredBy })}::jsonb, 'running')
    RETURNING id
  `;
  return { id: run.id, created: true };
}

async function finalizeRun(sql, runId, triggeredBy) {
  const [counts] = await sql`
    SELECT
      (SELECT COUNT(*) FROM web_results WHERE run_id = ${runId})::int AS web_count,
      (SELECT COUNT(*) FROM image_results WHERE run_id = ${runId})::int AS image_count
  `;
  const [run] = await sql`SELECT error, metadata FROM scrape_runs WHERE id = ${runId} LIMIT 1`;
  const errors = run?.error ? String(run.error).split("\n").filter(Boolean) : [];
  const succeeded = counts.web_count + counts.image_count > 0;
  const status = errors.length === 0 ? "completed" : succeeded ? "partial" : "failed";
  const metadata = { ...(run?.metadata ?? {}), triggeredBy, lastFinalizedAt: new Date().toISOString() };
  await sql`
    UPDATE scrape_runs
    SET completed_at = now(), status = ${status}, web_count = ${counts.web_count}, image_count = ${counts.image_count},
        metadata = ${JSON.stringify(metadata)}::jsonb
    WHERE id = ${runId}
  `;
  return { id: runId, status, webCount: counts.web_count, imageCount: counts.image_count };
}

/**
 * Scrape a subset of keywords. Every call appends to today's daily snapshot
 * (WIB), so one keyword per invocation stays well under Hobby's 60s limit.
 *
 * @param {string} triggeredBy label stored in metadata
 * @param {string[]} [keywords] keywords to process, defaults to all
 */
export async function runScrape(triggeredBy = "cron", keywords = KEYWORDS) {
  const sql = getSql();
  const targets = keywords.filter((keyword) => KEYWORDS.includes(keyword));
  if (targets.length === 0) throw new Error("Minimal satu keyword yang valid diperlukan.");

  const { id: runId } = await getOrCreateDailyRun(sql, triggeredBy);
  const errors = [];
  const webByUrl = new Map();
  const imagesByUrl = new Map();

  for (const keyword of targets) {
    const query = `site:${DOMAIN} ${keyword}`;
    try {
      const data = await searchSerpApi("google", query, { google_domain: "google.com", device: "desktop", num: "100" });
      for (const item of data.organic_results ?? []) {
        const url = resolveGoogleUrl(item.link ?? "");
        const key = url || `${item.title ?? ""}|${item.snippet ?? ""}`;
        const previous = webByUrl.get(key);
        if (previous) {
          if (!previous.matched_keywords.includes(keyword)) previous.matched_keywords.push(keyword);
        } else {
          webByUrl.set(key, {
            title: item.title ?? "",
            url,
            snippet: item.snippet ?? "",
            position: item.position ?? null,
            source: item.source ?? null,
            displayed_link: item.displayed_link ?? null,
            favicon: item.favicon ?? null,
            matched_keywords: [keyword],
            raw: item,
          });
        }
      }
    } catch (error) {
      errors.push(`web/${keyword}: ${error.message}`);
    }

    try {
      const data = await searchSerpApi("google_images", query, { ijn: "0" });
      for (const item of data.images_results ?? []) {
        const sourceUrl = resolveGoogleUrl(item.link ?? "");
        const imageUrl = item.original ?? "";
        const key = imageUrl || `${sourceUrl}|${item.title ?? ""}`;
        const previous = imagesByUrl.get(key);
        if (previous) {
          if (!previous.matched_keywords.includes(keyword)) previous.matched_keywords.push(keyword);
        } else {
          imagesByUrl.set(key, {
            title: item.title ?? "",
            image_url: imageUrl,
            thumbnail: item.thumbnail ?? null,
            source_url: sourceUrl,
            source: item.source ?? null,
            position: item.position ?? null,
            matched_keywords: [keyword],
            raw: item,
          });
        }
      }
    } catch (error) {
      errors.push(`images/${keyword}: ${error.message}`);
    }
  }

  if (errors.length) {
    await sql`UPDATE scrape_runs SET error = LEFT(COALESCE(error || E'\n', '') || ${errors.join("\n")}, 5000) WHERE id = ${runId}`;
  }
  await insertInChunks(sql, runId, [...webByUrl.values()], "web");
  await insertInChunks(sql, runId, [...imagesByUrl.values()], "images");
  return finalizeRun(sql, runId, triggeredBy);
}
