export type AccountStatus =
  | "idle"
  | "connecting"
  | "qr"
  | "open"
  | "closing"
  | "unlinked"
  | "replaced"
  | "error";

export type UIStatus = "connected" | "scan_qr" | "connecting" | "disconnected";

export interface WhatsAppAccount {
  id: string;
  name: string;
  status: AccountStatus;
  uiStatus: UIStatus;
  phoneNumber?: string;
  profileName?: string;
  qr?: string | null;
  browserDesc?: string;
  showOnline?: boolean;
  createdAt: number;
  updatedAt: number;
  messagesCount?: number;
  chatsCount?: number;
}

export enum NamePriority {
  UNKNOWN = 0,
  PHONE_OR_FALLBACK = 1,
  CHAT_NAME = 2,
  PUSH_NAME = 3,
  VERIFIED_NAME = 4,
  CONTACT_NAME = 5,
}

export interface WhatsAppChat {
  jid: string;
  name: string;
  phoneNumber?: string;
  lastMessage?: string;
  timestamp: number | null;
  pinned?: number;
  unreadCount: number;
  lastMessageKey?: unknown;
  historyComplete?: boolean;
  namePriority?: number;
}

export type MessageType =
  | "text"
  | "image"
  | "video"
  | "audio"
  | "document"
  | "sticker"
  | "system"
  | "unsupported";

export type MessageStatus = "pending" | "sent" | "delivered" | "read" | "error" | "deleted";

export interface WhatsAppMessage {
  id: string;
  chatJid: string;
  fromMe: boolean;
  sender: string;
  text: string;
  type: MessageType;
  mediaMime?: string | null;
  fileSize?: number | null;
  duration?: number | null;
  fileName?: string | null;
  thumbnail?: string | null;
  mediaStatus?: "ready" | "unavailable" | null;
  status: MessageStatus;
  timestamp: number | null;
  seq?: number;
  rawKey?: unknown;
  reactions?: Array<{ text: string; sender?: string }>;
  isForwarded?: boolean;
}

export interface WhatsAppContact {
  jid: string;
  name: string;
  phoneNumber?: string;
  isGroup?: boolean;
  unreadCount?: number;
  hasChat?: boolean;
  lastMessage?: string;
  timestamp?: number | null;
  namePriority?: number;
}

export interface SSEEvent<T = unknown> {
  type: string;
  accountId: string;
  data: T;
  timestamp: number;
}
