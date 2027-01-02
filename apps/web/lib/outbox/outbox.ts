import { query } from "@/lib/db";

export type OutboxSourceModule =
  | "accounting"
  | "store"
  | "marketing"
  | "hr"
  | "custom";

export type OutboxPayloadType = "text" | "link" | "pdf" | "image";
export type OutboxStatus = "queued" | "sent" | "failed";
export type OutboxChannel = "whatsapp" | "gmail" | "copy_link";

export interface ShareOutboxItem {
  id: string;
  user_id: string;
  source_module: OutboxSourceModule;
  source_ref_id: string | null;
  title: string;
  payload_type: OutboxPayloadType;
  message_text: string;
  link_url: string | null;
  file_url: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  recipient_email: string | null;
  status: OutboxStatus;
  last_channel: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShareOutboxLog {
  id: string;
  user_id: string;
  outbox_id: string | null;
  item_title: string;
  source_module: string;
  channel: OutboxChannel;
  channel_account: string | null;
  recipient_label: string | null;
  message_preview: string | null;
  status: "sent" | "failed";
  error_message: string | null;
  sent_at: string;
}

let ensured = false;
let ensurePromise: Promise<void> | null = null;

export async function ensureOutboxTables(): Promise<void> {
  if (ensured) return;
  if (!ensurePromise) {
    ensurePromise = (async () => {
      await query(`
        CREATE TABLE IF NOT EXISTS share_outbox (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL,
          source_module TEXT NOT NULL DEFAULT 'custom',
          source_ref_id TEXT,
          title TEXT NOT NULL,
          payload_type TEXT NOT NULL DEFAULT 'text',
          message_text TEXT NOT NULL DEFAULT '',
          link_url TEXT,
          file_url TEXT,
          recipient_name TEXT,
          recipient_phone TEXT,
          recipient_email TEXT,
          status TEXT NOT NULL DEFAULT 'queued',
          last_channel TEXT,
          created_by UUID,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_share_outbox_user_status
        ON share_outbox (user_id, status, created_at DESC)
      `);
      await query(`
        CREATE TABLE IF NOT EXISTS share_outbox_logs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL,
          outbox_id UUID REFERENCES share_outbox(id) ON DELETE SET NULL,
          item_title TEXT NOT NULL,
          source_module TEXT NOT NULL,
          channel TEXT NOT NULL,
          channel_account TEXT,
          recipient_label TEXT,
          message_preview TEXT,
          status TEXT NOT NULL DEFAULT 'sent',
          error_message TEXT,
          sent_by UUID,
          sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_share_outbox_logs_user_sent
        ON share_outbox_logs (user_id, sent_at DESC)
      `);
      ensured = true;
    })().catch((err) => {
      ensurePromise = null;
      throw err;
    });
  }
  await ensurePromise;
}

export function normalizeWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
}
