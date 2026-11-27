import { proxyToService } from "@/lib/whatsapp/proxy";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxyToService(`/instances/${encodeURIComponent(id)}`, request);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxyToService(`/instances/${encodeURIComponent(id)}`, request);
}
