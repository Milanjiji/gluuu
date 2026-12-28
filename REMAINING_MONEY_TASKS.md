# Remaining Money & Accounting Tasks (Roadmap)

This file tracks the remaining **Money, Tax & Finance** modules to reach full parity with Tally / Zoho Books on top of the existing core accounting, POS, storefront, and 21 industry verticals.

## Already Completed (Core Money Engine)
- Sales & Receivables: Estimates, Sales Orders, Invoices, POS Counter Billing, Online Storefront, Credit Notes, Customer Payments, Receivables Aging
- Purchases & Payables: Purchase Orders, GRNs, Bills, Expenses, Vendor Credits, Vendor Payments, Payables Aging
- Banking & Books: Chart of Accounts, Journal Entries, Bank Accounts & BRS, Transfers, Day Book, Trial Balance, Profit & Loss, Inventory Valuation, Audit Log
- GST Compliance: GSTR-1 (with JSON export), GSTR-3B, GST Reconciliation

---

## Remaining Money & Finance Tasks

1. **Payroll & Staff Salaries**
   - Employee salary structures (Basic, HRA, Allowances, Deductions)
   - Monthly payroll runs, payslip PDFs, PF / ESI / PT tracking
   - Staff salary advances & automatic salary expense journal posting

2. **TDS & TCS (Tax Deducted / Collected at Source)**
   - TDS sections (e.g., 194C, 194J, 194I, 194H) on Vendor Bills & Contractor/Rent payouts
   - TCS on high-value sales where applicable
   - TDS Payable ledger, challan tracking, and quarterly return summary (26Q / 24Q)

3. **Fixed Assets & Depreciation**
   - Asset register (Machinery, Vehicles, Computers, Furniture) linked to purchase bills
   - Straight-Line (SLM) & Written-Down Value (WDV) depreciation schedules
   - Automatic monthly/annual depreciation journal entries & disposal gain/loss

4. **Live Payment Links / Gateway Integration**
   - Razorpay / Cashfree / Stripe / UPI payment links embedded on Invoices & Online Storefront
   - Webhook listener to auto-mark invoices as paid and record `accounting_payments`

5. **Budgets & Cashflow Forecasting**
   - Monthly / quarterly budgets by expense/revenue account or department
   - Budget vs. Actual variance reports and 30/60/90-day cashflow projection

6. **Live E-Invoice (IRN / QR) & E-Way Bill Portal Sync**
   - GSP / NIC API integration to generate IRN & signed QR codes on B2B invoices
   - Automated E-Way Bill generation from Invoices and Logistics LR trips

---

## Customers & Marketing (CRM) Tasks

1. **Customer 360 & Smart Segments**
   - Unify every buyer from POS, Invoices, and Online Storefront into one view (total spend, order count, last visit, tags)
   - Auto-group into **VIPs**, **Repeat Buyers**, **New Leads**, and **Inactive / Win-Back** (e.g., no purchase in 45+ days)

2. **Leads & Sales Pipeline (CRM)**
   - Capture inquiries from Website forms, Walk-ins, Phone, Instagram/Facebook, and WhatsApp into one pipeline: `New Lead → Contacted → Quoted → Won / Lost`, with follow-up reminders

3. **Multi-Channel Campaigns & Ad ROI Tracking**
   - **Email (Gmail / SMTP):** Send promo/festival/win-back emails directly to any customer segment
   - **Website & Storefront:** Promo banners, lead-capture forms, and coupon codes
   - **Instagram / Facebook / Google Ads:** Track Ad Spend vs. Leads vs. Actual Sales (ROI) using tracked promo codes / UTM links, plus a Post & Offer Planner
   - **WhatsApp:** Broadcasts & alerts (kept modular/ready while WhatsApp is under maintenance)

4. **Loyalty, Coupons & Referrals**
   - Reward points, discount coupons, and referral codes that work in both Counter Billing (POS) and the Online Storefront

---

## Pre-Deployment Reminder
- Remove `/masterdelete` (`apps/web/app/masterdelete` and `apps/web/app/api/masterdelete`) before deploying to production.
