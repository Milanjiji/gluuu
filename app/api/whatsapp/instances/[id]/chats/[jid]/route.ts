import { proxyToService } from "@/lib/whatsapp/proxy";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; jid: string }> }
) {
  const { id, jid } = await params;
  return proxyToService(`/instances/${encodeURIComponent(id)}/chats/${encodeURIComponent(jid)}`, request);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; jid: string }> }
) {
  const { id, jid } = await params;
  return proxyToService(`/instances/${encodeURIComponent(id)}/chats/${encodeURIComponent(jid)}`, request);
}
