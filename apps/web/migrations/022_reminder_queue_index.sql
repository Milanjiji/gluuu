-- Reminder queue performance: support the set-based overdue aggregation in
-- getReminderQueue (lib/accounting/reminders.ts). The queue filters invoices
-- by user + status + issue_date and groups by contact_id. Existing indexes lead
-- with user_id but do not cover the (status, issue_date, contact_id) shape, so
-- the planner fell back to a user-filtered scan with a join filter over all
-- contacts of the user. This index lets the planner stream only the user's
-- sent/partially_paid/paid invoices up to the as-of date, grouped by contact.
CREATE INDEX IF NOT EXISTS accounting_invoices_user_status_issue_contact_idx
  ON accounting_invoices (user_id, status, issue_date, contact_id);
