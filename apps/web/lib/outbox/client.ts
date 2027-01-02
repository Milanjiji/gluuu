import type { OutboxPayloadType, OutboxSourceModule } from "@/lib/outbox/outbox";

export interface StageOutboxInput {
  source_module: OutboxSourceModule;
  source_ref_id?: string | null;
  title: string;
  payload_type?: OutboxPayloadType;
  message_text?: string;
  link_url?: string | null;
  file_url?: string | null;
  recipient_name?: string | null;
  recipient_phone?: string | null;
  recipient_email?: string | null;
}

export function notifyOutboxUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("gluuu:outbox-updated"));
  }
}

export async function stageToMediator(input: StageOutboxInput): Promise<{
  success: boolean;
  error?: string;
}> {
  const res = await fetch("/api/outbox", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    error?: string;
  };
  if (res.ok && data.success) {
    notifyOutboxUpdated();
    return { success: true };
  }
  return { success: false, error: data.error || "Failed to stage item to Mediator" };
}
