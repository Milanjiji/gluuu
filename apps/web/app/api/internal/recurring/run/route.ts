import crypto from "crypto";
import { NextResponse } from "next/server";
import { runDueProfiles } from "@/lib/accounting/recurring";

export const maxDuration = 60;

/**
 * Internal scheduler endpoint for recurring invoices and expenses.
 * Vercel Cron invokes this endpoint via GET and sends `Authorization: Bearer <CRON_SECRET>`
 * from the CRON_SECRET env var; daily is the smallest interval on the Vercel free plan.
 * Both GET and POST are supported and safe to call any number of times.
 */
function constantTimeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB) && a.length === b.length;
}

async function handleCronRun(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { success: false, error: "CRON_SECRET is not configured" },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const token = match?.[1]?.trim() || "";

  if (!token || !constantTimeEqual(token, secret)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const counts = await runDueProfiles({ batchLimit: 200, timeBudgetMs: 45_000 });
  return NextResponse.json({
    success: true,
    ...counts,
  });
}

export async function GET(request: Request) {
  return handleCronRun(request);
}

export async function POST(request: Request) {
  return handleCronRun(request);
}
