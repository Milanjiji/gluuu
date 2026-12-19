import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  MAX_STORE_IMAGE_BYTES,
  STORE_BUCKET_NAME,
} from "@/lib/store/store-config";
import { detectImageSignature } from "@/lib/store/store-math";

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Image upload is not configured. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.",
      },
      { status: 503 }
    );
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return badRequest("Select a JPG, PNG, or WebP image file to upload.");
  }

  if (file.size > MAX_STORE_IMAGE_BYTES) {
    return badRequest("Image must be 3 MB or smaller.");
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const sig = detectImageSignature(bytes);
  if (!sig.ok) {
    return badRequest("Unsupported or invalid image file. Only real JPG, PNG, and WebP images are allowed.");
  }

  const objectPath = `${authResult.businessId}/${crypto.randomUUID()}.${sig.ext}`;
  const uploadEndpoint = `${supabaseUrl}/storage/v1/object/${STORE_BUCKET_NAME}/${objectPath}`;

  try {
    const res = await fetch(uploadEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        apikey: serviceRoleKey,
        "Content-Type": sig.mime,
        "x-upsert": "false",
      },
      body: bytes,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("[store/upload] Supabase upload failed:", res.status, text);
      return NextResponse.json(
        { success: false, error: "Could not upload image to storage." },
        { status: 502 }
      );
    }

    const publicUrl = `${supabaseUrl}/storage/v1/object/public/${STORE_BUCKET_NAME}/${objectPath}`;
    return NextResponse.json({ success: true, url: publicUrl });
  } catch (err) {
    console.error("[store/upload] Error:", err);
    return NextResponse.json(
      { success: false, error: "Unable to reach image storage right now." },
      { status: 502 }
    );
  }
}
