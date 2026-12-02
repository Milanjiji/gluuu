import { auth } from "@/auth";
import { signUserToken } from "@/lib/auth/user-token";
import { getServerSecret, getServerUrl } from "@/lib/whatsapp/proxy";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const reqUrl = new URL(request.url);
  const search = reqUrl.search || "";
  try {
    const url = `${getServerUrl()}/events${search}`;
    const upstream = await fetch(url, {
      headers: {
        "x-server-secret": getServerSecret(),
        "x-user-token": signUserToken(session.user.id),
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
