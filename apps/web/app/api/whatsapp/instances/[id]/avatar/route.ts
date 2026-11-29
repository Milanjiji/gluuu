import { proxyToService } from "@/lib/whatsapp/proxy";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const url = new URL(request.url);
  const query = url.search || "";
  return proxyToService(`/instances/${encodeURIComponent(id)}/avatar${query}`, request);
}
