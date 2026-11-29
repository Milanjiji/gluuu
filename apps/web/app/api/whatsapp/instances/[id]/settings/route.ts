import { proxyToService } from "@/lib/whatsapp/proxy";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxyToService(`/instances/${encodeURIComponent(id)}/settings`, request);
}
