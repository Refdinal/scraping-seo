export const prerender = false;

export async function GET() {
  const response = await fetch('https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js');
  if (!response.ok) return new Response('Chart library unavailable.', { status: 502 });

  return new Response(await response.arrayBuffer(), {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
