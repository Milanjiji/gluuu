import { proxyToService } from "@/lib/whatsapp/proxy";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxyToService(`/instances/${encodeURIComponent(id)}/chats`, request);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxyToService(`/instances/${encodeURIComponent(id)}/chats`, request);
}
