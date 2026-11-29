import { NextRequest } from "next/server";
import { proxyToService } from "@/lib/whatsapp/proxy";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; messageId: string }> }
) {
  const { id, messageId } = await params;
  const url = new URL(request.url);
  const query = url.search || "";
  return proxyToService(
    `/instances/${encodeURIComponent(id)}/media/${encodeURIComponent(messageId)}/download${query}`,
    request
  );
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; messageId: string }> }
) {
  const { id, messageId } = await params;
  const url = new URL(request.url);
  const query = url.search || "";
  return proxyToService(
    `/instances/${encodeURIComponent(id)}/media/${encodeURIComponent(messageId)}/download${query}`,
    request
  );
}
