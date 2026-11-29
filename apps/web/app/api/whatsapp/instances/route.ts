import { proxyToService } from "@/lib/whatsapp/proxy";

export async function GET(request: Request) {
  return proxyToService("/instances", request);
}

export async function POST(request: Request) {
  return proxyToService("/instances", request);
}
