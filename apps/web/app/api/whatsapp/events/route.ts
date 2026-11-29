const WA_PORT = process.env.WA_PORT || "4001";
const WA_SECRET = process.env.WA_SECRET || "gluuu_secret_wa_service_2026";

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const search = reqUrl.search || "";
  const url = `http://127.0.0.1:${WA_PORT}/events${search}`;
  try {
    const upstream = await fetch(url, {
      headers: {
        "x-wa-secret": WA_SECRET,
      },
      cache: "no-store",
    });

    if (!upstream.ok || !upstream.body) {
      return new Response("Service unavailable", { status: 503 });
    }

    return new Response(upstream.body, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return new Response(`WhatsApp service not running: ${msg}`, { status: 503 });
  }
}
