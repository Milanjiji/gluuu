import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let mockActorId: string | null = null;
let mockCookieBusinessId: string | null = null;

vi.mock("@/auth", () => ({
  auth: async () => (mockActorId ? { user: { id: mockActorId } } : null),
  normalizeUserRole: () => "owner",
}));

import { query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import { getTrialBalanceFromLedger } from "@/lib/accounting/ledger";
import { getInventoryValuation } from "@/lib/accounting/reports";
import { addMember } from "@/lib/accounting/team";
import { createAccountingItem } from "@/lib/accounting/items";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";
import { getPublicStoreBySlug } from "@/lib/store/store";

import { GET as getStoreProductsRoute, POST as postStoreProductRoute } from "@/app/api/store/products/route";
import {
  PATCH as patchStoreProductRoute,
  DELETE as deleteStoreProductRoute,
} from "@/app/api/store/products/[itemId]/route";
import { PUT as putStoreSettingsRoute } from "@/app/api/store/settings/route";
import { GET as getAccountingItemsRoute } from "@/app/api/accounting/items/route";

const runDb = process.env.RUN_DB_TESTS === "1";

function reqFor(
  url: string,
  opts: { method?: string; body?: unknown } = {}
): Request {
  const headers: Record<string, string> = {};
  if (mockCookieBusinessId) headers["cookie"] = `active_business=${mockCookieBusinessId}`;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  return new Request(`http://localhost${url}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

async function createBizUser(name: string, prefix: string) {
  const email = `${prefix}-${crypto.randomUUID()}@example.com`;
  const res = await query<{ id: string }>(
    `INSERT INTO auth_users (email, name, email_verified_at)
     VALUES ($1, $2, now())
     RETURNING id`,
    [email, name]
  );
  const id = res.rows[0].id;
  await query(
    `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
     VALUES ($1, $1, 'owner', $1) ON CONFLICT DO NOTHING`,
    [id]
  );
  await ensureDefaultAccounts(id);
  return { id, email, name };
}

describe.skipIf(!runDb)("Store 2 DB, HTTP, Stock/Ledger & Isolation", () => {
  let ownerA: { id: string; email: string; name: string };
  let ownerB: { id: string; email: string; name: string };
  let staffA: { id: string; email: string; name: string };
  let accountantA: { id: string; email: string; name: string };

  let slugA = "";
  let nonTrackedId = "";
  let trackedId = "";
  let usedItemId = "";
  let contactAId = "";
  let invoiceAId = "";

  beforeAll(async () => {
    ownerA = await createBizUser("Store2 Owner A", "s2-owner-a");
    ownerB = await createBizUser("Store2 Owner B", "s2-owner-b");
    staffA = await createBizUser("Store2 Staff A", "s2-staff-a");
    accountantA = await createBizUser("Store2 Accountant A", "s2-acct-a");

    await addMember(ownerA.id, staffA.id, "staff", SYSTEM_AUDIT_CONTEXT);
    await addMember(ownerA.id, accountantA.id, "accountant", SYSTEM_AUDIT_CONTEXT);

    slugA = `store2-${crypto.randomUUID().slice(0, 8)}`;
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;

    const settingsRes = await putStoreSettingsRoute(
      reqFor("/api/store/settings", {
        method: "PUT",
        body: {
          store_name: "Store 2 Shop",
          slug: slugA,
          is_published: true,
          hero_title: "Store 2 Hero",
          hero_subtitle: "Fresh items",
          primary_button_label: "Browse",
          secondary_button_label: "WhatsApp",
          whatsapp_number: "919876543210",
          products_heading: "Catalogue",
        },
      })
    );
    expect(settingsRes.status).toBe(200);
  });

  afterAll(async () => {
    await withTransaction(async (client) => {
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      for (const u of [ownerA, ownerB, staffA, accountantA]) {
        if (!u?.id) continue;
        await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_stock_movements WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_ledger_entries WHERE user_id = $1`, [u.id]);
        await client.query(
          `DELETE FROM accounting_business_members WHERE member_user_id = $1 OR business_id = $1`,
          [u.id]
        );
        await client.query(`DELETE FROM auth_users WHERE id = $1`, [u.id]);
      }
    });
  });

  it("creates a non-tracked product from store, visible in accounting & public store with no cost fields", async () => {
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;

    const res = await postStoreProductRoute(
      reqFor("/api/store/products", {
        method: "POST",
        body: {
          name: "Ceramic Mug",
          sale_price: 299,
          unit: "pcs",
          gst_rate: 18,
          hsn_code: "6912",
          shop_description: "Handmade mug",
          store_sort: 1,
          show_in_store: true,
          track_stock: false,
        },
      })
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.product.name).toBe("Ceramic Mug");
    expect(data.duplicateNameWarning).toBeNull();
    nonTrackedId = data.product.id;

    // Appears in accounting items with in_store=true filter
    const accRes = await getAccountingItemsRoute(reqFor("/api/accounting/items?in_store=true"));
    expect(accRes.status).toBe(200);
    const accData = await accRes.json();
    const found = (accData.items as Array<{ id: string; show_in_store: boolean }>).find(
      (i) => i.id === nonTrackedId
    );
    expect(found).toBeDefined();
    expect(found?.show_in_store).toBe(true);

    // No stock movements or ledger entries for non-tracked item
    const movRes = await query(`SELECT count(*)::int AS c FROM accounting_stock_movements WHERE item_id = $1`, [
      nonTrackedId,
    ]);
    expect(movRes.rows[0].c).toBe(0);

    // Public store includes it without cost fields
    const pub = await getPublicStoreBySlug(slugA);
    expect(pub).not.toBeNull();
    const pubItem = pub?.products.find((p) => p.id === nonTrackedId);
    expect(pubItem).toBeDefined();
    expect(pubItem?.name).toBe("Ceramic Mug");
    const serialized = JSON.stringify(pubItem);
    expect(serialized).not.toContain("opening_unit_cost");
    expect(serialized).not.toContain("purchase_price");
    expect(serialized).not.toContain("average_cost");
  });

  it("creates a tracked-stock product with opening stock, posts opening movement & ledger entry, and matches trial balance & valuation", async () => {
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;

    const res = await postStoreProductRoute(
      reqFor("/api/store/products", {
        method: "POST",
        body: {
          name: "Brass Kettle",
          sale_price: 450,
          unit: "pcs",
          gst_rate: 18,
          hsn_code: "7418",
          shop_description: "Heavy brass kettle",
          store_sort: 2,
          show_in_store: true,
          track_stock: true,
          stock_qty: 10,
          opening_unit_cost: 150,
        },
      })
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.success).toBe(true);
    trackedId = data.product.id;

    // Stock movement exists
    const movRes = await query<{
      source_type: string;
      qty_change: string;
      value_paise: string;
    }>(
      `SELECT source_type, qty_change::text, value_paise::text
       FROM accounting_stock_movements
       WHERE user_id = $1 AND item_id = $2 AND reversed_at IS NULL`,
      [ownerA.id, trackedId]
    );
    expect(movRes.rows).toHaveLength(1);
    expect(movRes.rows[0].source_type).toBe("opening");
    expect(Number(movRes.rows[0].qty_change)).toBe(10);
    expect(Number(movRes.rows[0].value_paise)).toBe(150000);

    // Opening stock ledger entry exists
    const ledgerRes = await query<{ source_type: string }>(
      `SELECT source_type
       FROM accounting_ledger_entries
       WHERE user_id = $1 AND source_type = 'opening_stock' AND source_id = $2`,
      [ownerA.id, trackedId]
    );
    expect(ledgerRes.rows).toHaveLength(1);

    // Trial balance balanced & inventory valuation matches
    const today = new Date().toISOString().slice(0, 10);
    const tb = await getTrialBalanceFromLedger(ownerA.id, { asOf: today });
    expect(tb.balanced).toBe(true);

    const val = await getInventoryValuation(ownerA.id, { asOf: today });
    expect(val.matches).toBe(true);
    expect(val.totalValue).toBe("1500.00");

    // Public store contains Brass Kettle with no cost value (150) or cost keys
    const pub = await getPublicStoreBySlug(slugA);
    const pubItem = pub?.products.find((p) => p.id === trackedId);
    expect(pubItem).toBeDefined();
    const serialized = JSON.stringify(pubItem);
    expect(serialized).not.toContain("opening_unit_cost");
    expect(serialized).not.toContain("purchase_price");
    expect(serialized).not.toContain("average_cost");
    expect(serialized).not.toContain("150");
  });

  it("reflects edits in both accounting items and public store, and hides when show_in_store=false or deactivated", async () => {
    mockActorId = accountantA.id;
    mockCookieBusinessId = ownerA.id;

    const patchRes = await patchStoreProductRoute(
      reqFor(`/api/store/products/${trackedId}`, {
        method: "PATCH",
        body: {
          name: "Brass Kettle Deluxe",
          sale_price: 499,
          gst_rate: 12,
          hsn_code: "7419",
          shop_description: "Updated description",
        },
      }),
      { params: Promise.resolve({ itemId: trackedId }) }
    );
    expect(patchRes.status).toBe(200);

    const accRes = await getAccountingItemsRoute(reqFor("/api/accounting/items?in_store=true"));
    const accData = await accRes.json();
    const accItem = (accData.items as Array<{ id: string; name: string; sale_price: number; gst_rate: number }>).find(
      (i) => i.id === trackedId
    );
    expect(accItem?.name).toBe("Brass Kettle Deluxe");
    expect(Number(accItem?.sale_price)).toBe(499);
    expect(Number(accItem?.gst_rate)).toBe(12);

    const pub1 = await getPublicStoreBySlug(slugA);
    const pubItem1 = pub1?.products.find((p) => p.id === trackedId);
    expect(pubItem1?.name).toBe("Brass Kettle Deluxe");
    expect(pubItem1?.pricePaise).toBe(49900);

    // Hide from store -> absent from public store
    const hideRes = await patchStoreProductRoute(
      reqFor(`/api/store/products/${trackedId}`, {
        method: "PATCH",
        body: { show_in_store: false },
      }),
      { params: Promise.resolve({ itemId: trackedId }) }
    );
    expect(hideRes.status).toBe(200);
    const pub2 = await getPublicStoreBySlug(slugA);
    expect(pub2?.products.find((p) => p.id === trackedId)).toBeUndefined();

    // Show again, then deactivate -> cannot be shown when inactive
    const deactRes = await patchStoreProductRoute(
      reqFor(`/api/store/products/${trackedId}`, {
        method: "PATCH",
        body: { is_active: false },
      }),
      { params: Promise.resolve({ itemId: trackedId }) }
    );
    expect(deactRes.status).toBe(200);
    const pub3 = await getPublicStoreBySlug(slugA);
    expect(pub3?.products.find((p) => p.id === trackedId)).toBeUndefined();

    // Reactivate and restore show_in_store
    const reactRes = await patchStoreProductRoute(
      reqFor(`/api/store/products/${trackedId}`, {
        method: "PATCH",
        body: { is_active: true, show_in_store: true },
      }),
      { params: Promise.resolve({ itemId: trackedId }) }
    );
    expect(reactRes.status).toBe(200);
    const pub4 = await getPublicStoreBySlug(slugA);
    expect(pub4?.products.find((p) => p.id === trackedId)).toBeDefined();
  });

  it("emits non-blocking duplicate-name warning and still creates item", async () => {
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;

    const dupRes = await postStoreProductRoute(
      reqFor("/api/store/products", {
        method: "POST",
        body: {
          name: "ceramic mug",
          sale_price: 310,
          show_in_store: true,
        },
      })
    );
    expect(dupRes.status).toBe(201);
    const data = await dupRes.json();
    expect(data.success).toBe(true);
    expect(data.duplicateNameWarning.toLowerCase()).toContain("ceramic mug");
    usedItemId = data.product.id;
  });

  it("blocks deleting an item used on an invoice (409) and allows deleting unused item (200)", async () => {
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;

    // Create contact & invoice referencing usedItemId
    const cRes = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, type, name)
       VALUES ($1, 'customer', 'Buyer A')
       RETURNING id`,
      [ownerA.id]
    );
    contactAId = cRes.rows[0].id;

    const invRes = await query<{ id: string }>(
      `INSERT INTO accounting_invoices (
         user_id, contact_id, invoice_number, status, issue_date, subtotal, tax_total, total
       ) VALUES ($1, $2, 'INV-S2-1', 'draft', CURRENT_DATE, 310, 0, 310)
       RETURNING id`,
      [ownerA.id, contactAId]
    );
    invoiceAId = invRes.rows[0].id;

    await query(
      `INSERT INTO accounting_invoice_items (
         invoice_id, item_id, description, quantity, unit_price, gst_rate, tax_amount, line_total
       ) VALUES ($1, $2, 'ceramic mug', 1, 310, 0, 0, 310)`,
      [invoiceAId, usedItemId]
    );

    const delUsed = await deleteStoreProductRoute(
      reqFor(`/api/store/products/${usedItemId}`, { method: "DELETE" }),
      { params: Promise.resolve({ itemId: usedItemId }) }
    );
    expect(delUsed.status).toBe(409);

    // Unused item can be deleted by owner
    const delUnused = await deleteStoreProductRoute(
      reqFor(`/api/store/products/${nonTrackedId}`, { method: "DELETE" }),
      { params: Promise.resolve({ itemId: nonTrackedId }) }
    );
    expect(delUnused.status).toBe(200);
  });

  it("enforces role permissions (401/403) and cross-business isolation (404)", async () => {
    // Unauthenticated
    mockActorId = null;
    mockCookieBusinessId = null;
    const unauth = await getStoreProductsRoute(reqFor("/api/store/products"));
    expect(unauth.status).toBe(401);

    // Staff cannot create, patch, or delete
    mockActorId = staffA.id;
    mockCookieBusinessId = ownerA.id;
    const staffRead = await getStoreProductsRoute(reqFor("/api/store/products"));
    expect(staffRead.status).toBe(200);

    const staffPost = await postStoreProductRoute(
      reqFor("/api/store/products", {
        method: "POST",
        body: { name: "Staff Denied", sale_price: 10 },
      })
    );
    expect(staffPost.status).toBe(403);

    const staffPatch = await patchStoreProductRoute(
      reqFor(`/api/store/products/${trackedId}`, {
        method: "PATCH",
        body: { name: "Hack" },
      }),
      { params: Promise.resolve({ itemId: trackedId }) }
    );
    expect(staffPatch.status).toBe(403);

    const staffDel = await deleteStoreProductRoute(
      reqFor(`/api/store/products/${trackedId}`, { method: "DELETE" }),
      { params: Promise.resolve({ itemId: trackedId }) }
    );
    expect(staffDel.status).toBe(403);

    // Accountant cannot delete (owner-only)
    mockActorId = accountantA.id;
    mockCookieBusinessId = ownerA.id;
    const acctDel = await deleteStoreProductRoute(
      reqFor(`/api/store/products/${trackedId}`, { method: "DELETE" }),
      { params: Promise.resolve({ itemId: trackedId }) }
    );
    expect(acctDel.status).toBe(403);

    // Other business gets 404 on PATCH & DELETE
    mockActorId = ownerB.id;
    mockCookieBusinessId = ownerB.id;
    const otherPatch = await patchStoreProductRoute(
      reqFor(`/api/store/products/${trackedId}`, {
        method: "PATCH",
        body: { name: "Cross Tenant" },
      }),
      { params: Promise.resolve({ itemId: trackedId }) }
    );
    expect(otherPatch.status).toBe(404);

    const otherDel = await deleteStoreProductRoute(
      reqFor(`/api/store/products/${trackedId}`, { method: "DELETE" }),
      { params: Promise.resolve({ itemId: trackedId }) }
    );
    expect(otherDel.status).toBe(404);
  });

  it("rolls back item, stock movement, ledger entry, and audit row on forced late failure", async () => {
    const countsBefore = await query<{
      items: number;
      movements: number;
      ledger: number;
      audits: number;
    }>(
      `SELECT
         (SELECT count(*)::int FROM accounting_items WHERE user_id = $1) AS items,
         (SELECT count(*)::int FROM accounting_stock_movements WHERE user_id = $1) AS movements,
         (SELECT count(*)::int FROM accounting_ledger_entries WHERE user_id = $1) AS ledger,
         (SELECT count(*)::int FROM accounting_audit_log WHERE user_id = $1) AS audits`,
      [ownerA.id]
    );

    await expect(
      createAccountingItem({
        userId: ownerA.id,
        actorId: ownerA.id,
        audit: SYSTEM_AUDIT_CONTEXT,
        data: {
          name: "Rollback Failure Item",
          type: "product",
          sale_price: 500,
          track_stock: true,
          stock_qty: 5,
          opening_unit_cost: 100,
          show_in_store: true,
        },
        afterWriteHook: async () => {
          throw new Error("FORCED_LATE_FAILURE");
        },
      })
    ).rejects.toThrow("FORCED_LATE_FAILURE");

    const countsAfter = await query<{
      items: number;
      movements: number;
      ledger: number;
      audits: number;
    }>(
      `SELECT
         (SELECT count(*)::int FROM accounting_items WHERE user_id = $1) AS items,
         (SELECT count(*)::int FROM accounting_stock_movements WHERE user_id = $1) AS movements,
         (SELECT count(*)::int FROM accounting_ledger_entries WHERE user_id = $1) AS ledger,
         (SELECT count(*)::int FROM accounting_audit_log WHERE user_id = $1) AS audits`,
      [ownerA.id]
    );

    console.log("STORE2_ROLLBACK_COUNTS", {
      before: countsBefore.rows[0],
      after: countsAfter.rows[0],
    });
    expect(countsAfter.rows[0]).toEqual(countsBefore.rows[0]);
  });

  it("records item.create, item.update, and item.delete audit logs", async () => {
    const auditRes = await query<{ action: string; count: number }>(
      `SELECT action, count(*)::int AS count
       FROM accounting_audit_log
       WHERE user_id = $1 AND action IN ('item.create', 'item.update', 'item.delete')
       GROUP BY action`,
      [ownerA.id]
    );
    const map = new Map(auditRes.rows.map((r) => [r.action, r.count]));
    expect(auditRes.rows.find((r) => r.action === "item.create")?.action).toBe("item.create");
    expect(auditRes.rows.find((r) => r.action === "item.update")?.action).toBe("item.update");
    expect(auditRes.rows.find((r) => r.action === "item.delete")?.action).toBe("item.delete");
    expect((map.get("item.create") || 0) >= 3).toBe(true);
    expect((map.get("item.update") || 0) >= 4).toBe(true);
    expect((map.get("item.delete") || 0) >= 1).toBe(true);
  });
});
