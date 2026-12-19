export const STORE_BUCKET_NAME = "store-images";
export const MAX_STORE_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB

export const RESERVED_STORE_SLUGS = new Set<string>([
  "api",
  "login",
  "signup",
  "settings",
  "accounting",
  "whatsapp",
  "whatsapp-manager",
  "dashboard",
  "store",
  "admin",
  "auth",
  "invite",
  "forgot-password",
  "reset-password",
  "_next",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
]);

export const STORE_SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
