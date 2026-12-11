import { NextResponse } from "next/server";
import { ReminderError } from "@/lib/accounting/reminders";
import { ReportValidationError } from "@/lib/accounting/reports";

export function handleReminderRouteError(err: unknown) {
  if (err instanceof ReminderError) {
    return NextResponse.json(
      {
        success: false,
        error: err.message,
        ...(err.details ? err.details : {}),
      },
      { status: err.status }
    );
  }
  if (err instanceof ReportValidationError) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 400 }
    );
  }
  return NextResponse.json(
    {
      success: false,
      error: err instanceof Error ? err.message : "Reminder request failed",
    },
    { status: 500 }
  );
}
