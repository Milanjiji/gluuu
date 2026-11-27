const WA_PORT = process.env.WA_PORT || "4001";
const WA_SECRET = process.env.WA_SECRET || "gluuu_secret_wa_service_2026";
const SERVICE_BASE_URL = `http://127.0.0.1:${WA_PORT}`;

export async function proxyToService(
  subpath: string,
  req?: Request,
  overrideOptions?: RequestInit
): Promise<Response> {
  const url = `${SERVICE_BASE_URL}${subpath}`;
  const headers = new Headers(overrideOptions?.headers || (req ? req.headers : undefined));
  headers.set("x-wa-secret", WA_SECRET);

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

  try {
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
        error: `WhatsApp service unreachable on port ${WA_PORT}. Run 'npm run dev:all' or 'npm run wa'. (${message})`,
      },
      { status: 503 }
    );
  }
}
