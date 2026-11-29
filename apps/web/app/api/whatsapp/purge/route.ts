import { proxyToService } from "@/lib/whatsapp/proxy";

export async function POST(request: Request) {
  return proxyToService("/purge", request);
}
