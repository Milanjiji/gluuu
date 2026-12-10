import { NextResponse } from "next/server";
import { BankError } from "@/lib/accounting/bank-import";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { ReportValidationError } from "@/lib/accounting/reports";

export function handleBankRouteError(err: unknown): NextResponse {
  if (err instanceof BankError) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: err.statusCode }
    );
  }
  if (err instanceof PeriodLockedError) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 409 }
    );
  }
  if (err instanceof LedgerImbalanceError) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 400 }
    );
  }
  if (err instanceof LedgerValidationError) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: err.statusCode }
    );
  }
  if (err instanceof ReportValidationError) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 400 }
    );
  }
  throw err;
}
