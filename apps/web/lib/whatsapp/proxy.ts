import { auth } from "@/auth";
import { signUserToken } from "@/lib/auth/user-token";

export function getServerUrl(): string {
  const raw = process.env.SERVER_URL?.trim();
  if (raw) return raw.replace(/\/+$/, "");
  if (process.env.WA_SERVICE_URL?.trim()) {
    throw new Error("WA_SERVICE_URL was renamed to SERVER_URL. Update your .env file.");
  }
  if (process.env.NODE_ENV !== "production") {
    const port = process.env.WA_PORT || "4001";
    return `http://127.0.0.1:${port}`;
  }
  throw new Error("SERVER_URL environment variable is required in production");
}

export function getServerSecret(): string {
  const secret = process.env.SERVER_SECRET?.trim();
  if (secret) return secret;
  if (process.env.WA_SECRET?.trim()) {
    throw new Error("WA_SECRET was renamed to SERVER_SECRET. Update your .env file.");
  }
  if (process.env.NODE_ENV !== "production") {
    return "gluuu_secret_server_2026";
  }
  throw new Error("SERVER_SECRET environment variable is required in production");
}

export async function proxyToService(
  subpath: string,
  req?: Request,
  overrideOptions?: RequestInit
): Promise<Response> {
  let baseUrl = "";
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    baseUrl = getServerUrl();
    const serverSecret = getServerSecret();
    const url = `${baseUrl}/whatsapp${subpath}`;
    const headers = new Headers(overrideOptions?.headers || (req ? req.headers : undefined));
    headers.set("x-server-secret", serverSecret);
    headers.set("x-user-token", signUserToken(session.user.id));

    const contentType = req?.headers.get("content-type") || "";
    let body: BodyInit | null | undefined = overrideOptions?.body;
    const isMultipart = contentType.includes("multipart/form-data");

    if (body === undefined && req && (req.method === "POST" || req.method === "PUT" || req.method === "PATCH")) {
      if (isMultipart) {
        body = req.body;
      } else {
        try {
          body = await req.text();
        } catch {
          body = null;
        }
      }
    }

    const res = await fetch(url, {
      method: overrideOptions?.method || req?.method || "GET",
      headers,
      body,
      cache: "no-store",
      // @ts-expect-error duplex is required for streaming request body in Node fetch
      duplex: isMultipart ? "half" : undefined,
      signal: req?.signal,
    });

    const isBinaryOrStream =
      res.ok &&
      res.headers.get("Content-Type") &&
      !res.headers.get("Content-Type")?.includes("application/json") &&
      !res.headers.get("Content-Type")?.includes("text/");

    if (isBinaryOrStream && res.body) {
      const responseHeaders = new Headers();
      const ct = res.headers.get("Content-Type");
      if (ct) responseHeaders.set("Content-Type", ct);
      const cl = res.headers.get("Content-Length");
      if (cl) responseHeaders.set("Content-Length", cl);
      const cd = res.headers.get("Content-Disposition");
      if (cd) responseHeaders.set("Content-Disposition", cd);
      const cc = res.headers.get("Cache-Control");
      if (cc) responseHeaders.set("Cache-Control", cc);

      return new Response(res.body, {
        status: res.status,
        headers: responseHeaders,
      });
    }

    const data = await res.text();
    return new Response(data, {
      status: res.status,
      headers: {
        "Content-Type": res.headers.get("Content-Type") || "application/json",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json(
      {
        success: false,
        error: `WhatsApp service unreachable${baseUrl ? ` at ${baseUrl}` : ""}. Run 'npm run dev:all' or 'npm run dev:server'. (${message})`,
      },
      { status: 503 }
    );
  }
}
