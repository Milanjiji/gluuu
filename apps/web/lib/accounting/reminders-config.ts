export const BATCH_MAX_ITEMS = 10;
export const BATCH_DELAY_MIN_MS = 3000;
export const BATCH_DELAY_MAX_MS = 8000;
export const MAX_MESSAGE_LENGTH = 3500;
export const MAX_INVOICES_IN_LIST = 10;

export const DEFAULT_REMINDER_TEMPLATE =
  "Hello {customer},\n\n" +
  "This is a friendly reminder from {business} regarding your overdue invoices totalling Rs {total_due} as of {today}.\n\n" +
  "{invoice_list}\n\n" +
  "Oldest overdue: {oldest_days} days.\n" +
  "Please arrange payment at your earliest convenience. Thank you.";

export const DEFAULT_REMINDER_LINE_TEMPLATE =
  "{invoice_number} dated {issue_date}: Rs {amount_due} (due {due_date}, {days_overdue} days overdue)";

export const REMINDER_PLACEHOLDERS = [
  "customer",
  "business",
  "total_due",
  "invoice_list",
  "oldest_days",
  "today",
] as const;

export const REMINDER_LINE_PLACEHOLDERS = [
  "invoice_number",
  "issue_date",
  "due_date",
  "amount_due",
  "days_overdue",
] as const;
