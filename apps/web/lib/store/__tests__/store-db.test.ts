import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let mockActorId: string | null = null;
let mockCookieBusinessId: string | null = null;

vi.mock("@/auth", () => ({
  auth: async () => (mockActorId ? { user: { id: mockActorId } } : null),
  normalizeUserRole: () => "owner",
}));

import { query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts, getAccountBySystemKey } from "@/lib/accounting/chart";
import { getTrialBalanceFromLedger, postEntry } from "@/lib/accounting/ledger";
import { addMember } from "@/lib/accounting/team";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";
import { getPublicStoreBySlug } from "@/lib/store/store";

import { GET as getStoreSettingsRoute, PUT as putStoreSettingsRoute } from "@/app/api/store/settings/route";
import { GET as getSlugCheckRoute } from "@/app/api/store/slug-check/route";
import { GET as getStoreProductsRoute } from "@/app/api/store/products/route";
import { PATCH as patchStoreProductRoute } from "@/app/api/store/products/[itemId]/route";
import { POST as postStoreUploadRoute } from "@/app/api/store/upload/route";

const runDb = process.env.RUN_DB_TESTS === "1";

function reqFor(
  url: string,
  opts: { method?: string; body?: unknown; formData?: FormData } = {}
): Request {
  const headers: Record<string, string> = {};
  if (mockCookieBusinessId) headers["cookie"] = `active_business=${mockCookieBusinessId}`;
  if (opts.formData) {
    return new Request(`http://localhost${url}`, {
      method: opts.method || "POST",
      headers,
      body: opts.formData,
    });
  }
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

describe.skipIf(!runDb)("Store 1 DB, HTTP, Isolation & Financial Invariants", () => {
  let ownerA: { id: string; email: string; name: string };
  let ownerB: { id: string; email: string; name: string };
  let staffA: { id: string; email: string; name: string };
  let accountantA: { id: string; email: string; name: string };

  let visibleItemId = "";
  let hiddenItemId = "";
  let inactiveItemId = "";
  let slugA = "";

  const origSupabaseUrl = process.env.SUPABASE_URL;
  const origSupabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = globalThis.fetch;

  beforeAll(async () => {
    ownerA = await createBizUser("Store Owner A", "store-oa");
    ownerB = await createBizUser("Store Owner B", "store-ob");
    staffA = await createBizUser("Store Staff A", "store-sa");
    accountantA = await createBizUser("Store Acc A", "store-aa");

    await addMember(ownerA.id, staffA.id, "staff", SYSTEM_AUDIT_CONTEXT);
    await addMember(ownerA.id, accountantA.id, "accountant", SYSTEM_AUDIT_CONTEXT);

    slugA = `sharma-store-${crypto.randomUUID().slice(0, 6)}`;

    // Seed an opening ledger entry + 3 items for Owner A
    const cashAcc = await getAccountBySystemKey(ownerA.id, "cash");
    const capAcc = await getAccountBySystemKey(ownerA.id, "owner_capital");
    await withTransaction((client) =>
      postEntry(client, {
        userId: ownerA.id,
        entryDate: "2026-08-01",
        narration: "Initial Capital",
        sourceType: "opening_balance",
        createdBy: ownerA.id,
        lines: [
          { accountId: cashAcc!.id, debitPaise: 500000, creditPaise: 0 },
          { accountId: capAcc!.id, debitPaise: 0, creditPaise: 500000 },
        ],
      })
    );

    const ins1 = await query<{ id: string }>(
      `INSERT INTO accounting_items (user_id, name, type, unit, sale_price, purchase_price, gst_rate, track_stock, stock_qty, is_active)
       VALUES ($1, 'Steel Chair', 'product', 'pcs', 1200.00, 700.00, 18, true, 5.000, true)
       RETURNING id`,
      [ownerA.id]
    );
    visibleItemId = ins1.rows[0].id;

    const ins2 = await query<{ id: string }>(
      `INSERT INTO accounting_items (user_id, name, type, unit, sale_price, purchase_price, gst_rate, track_stock, stock_qty, is_active)
       VALUES ($1, 'Internal Screw', 'product', 'pcs', 10.00, 4.00, 18, true, 100.000, true)
       RETURNING id`,
      [ownerA.id]
    );
    hiddenItemId = ins2.rows[0].id;

    const ins3 = await query<{ id: string }>(
      `INSERT INTO accounting_items (user_id, name, type, unit, sale_price, purchase_price, gst_rate, track_stock, stock_qty, is_active)
       VALUES ($1, 'Old Table', 'product', 'pcs', 2000.00, 1100.00, 18, false, 0, false)
       RETURNING id`,
      [ownerA.id]
    );
    inactiveItemId = ins3.rows[0].id;
  });

  afterAll(async () => {
    process.env.SUPABASE_URL = origSupabaseUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = origSupabaseKey;
    globalThis.fetch = origFetch;

    await withTransaction(async (client) => {
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      for (const uid of [staffA?.id, accountantA?.id, ownerB?.id, ownerA?.id].filter(Boolean)) {
        await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM accounting_ledger_entries WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM accounting_business_members WHERE member_user_id = $1 OR business_id = $1`, [uid]);
        await client.query(`DELETE FROM auth_users WHERE id = $1`, [uid]);
      }
    });
  });

  it("enforces store settings, public data isolation, RBAC, upload checks, audits, and zero ledger/stock change", async () => {
    const tbBefore = await getTrialBalanceFromLedger(ownerA.id, { asOf: "2026-08-20" });
    const ledCountBefore = Number((await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`, [ownerA.id])).rows[0].c);
    const stockBefore = (await query<{ id: string; stock_qty: string }>(`SELECT id, stock_qty::text FROM accounting_items WHERE user_id = $1 ORDER BY id`, [ownerA.id])).rows;

    // 1. Unauthenticated -> 401
    mockActorId = null;
    mockCookieBusinessId = null;
    expect((await getStoreSettingsRoute(reqFor("/api/store/settings"))).status).toBe(401);
    expect((await putStoreSettingsRoute(reqFor("/api/store/settings", { method: "PUT", body: {} }))).status).toBe(401);
    expect((await getSlugCheckRoute(reqFor("/api/store/slug-check?slug=abc"))).status).toBe(401);
    expect((await getStoreProductsRoute(reqFor("/api/store/products"))).status).toBe(401);
    expect((await patchStoreProductRoute(reqFor(`/api/store/products/${visibleItemId}`, { method: "PATCH", body: {} }), { params: Promise.resolve({ itemId: visibleItemId }) })).status).toBe(401);
    expect((await postStoreUploadRoute(reqFor("/api/store/upload", { method: "POST" }))).status).toBe(401);

    // 2. Upload route: 503 when env missing, 400 on fake signature & >3MB, 200 on real PNG
    mockActorId = ownerA.id;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect((await postStoreUploadRoute(reqFor("/api/store/upload", { method: "POST" }))).status).toBe(503);

    process.env.SUPABASE_URL = "https://demo.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";

    const fakeFd = new FormData();
    fakeFd.append("file", new File([new TextEncoder().encode("not-an-image")], "evil.jpg", { type: "image/jpeg" }));
    expect((await postStoreUploadRoute(reqFor("/api/store/upload", { method: "POST", formData: fakeFd }))).status).toBe(400);

    const bigPng = new Uint8Array(3 * 1024 * 1024 + 100);
    bigPng.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    const bigFd = new FormData();
    bigFd.append("file", new File([bigPng], "huge.png", { type: "image/png" }));
    expect((await postStoreUploadRoute(reqFor("/api/store/upload", { method: "POST", formData: bigFd }))).status).toBe(400);

    globalThis.fetch = (async () => new Response(JSON.stringify({ Key: "ok" }), { status: 200 })) as typeof fetch;
    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const okFd = new FormData();
    okFd.append("file", new File([validPng], "hero.png", { type: "image/png" }));
    const upRes = await postStoreUploadRoute(reqFor("/api/store/upload", { method: "POST", formData: okFd }));
    expect(upRes.status).toBe(200);
    const heroUrl = (await upRes.json()).url as string;
    expect(heroUrl).toContain("https://demo.supabase.co/storage/v1/object/public/store-images/");

    // 3. Reserved slug rejected -> 400
    const resReserved = await putStoreSettingsRoute(
      reqFor("/api/store/settings", {
        method: "PUT",
        body: {
          store_name: "Sharma Store",
          slug: "accounting",
          is_published: false,
          hero_title: "Welcome",
          primary_button_label: "See products",
          secondary_button_label: "Chat on WhatsApp",
          products_heading: "Our products",
        },
      })
    );
    expect(resReserved.status).toBe(400);

    // 4. Create unpublished store settings -> public returns null, owner preview returns store
    const putUnpub = await putStoreSettingsRoute(
      reqFor("/api/store/settings", {
        method: "PUT",
        body: {
          store_name: "Sharma Hardware",
          slug: slugA,
          is_published: false,
          hero_image_url: heroUrl,
          hero_title: "Quality Tools",
          hero_subtitle: "Wholesale and retail hardware",
          primary_button_label: "See products",
          secondary_button_label: "Chat on WhatsApp",
          whatsapp_number: "919876543210",
          products_heading: "Our products",
        },
      })
    );
    expect(putUnpub.status).toBe(200);
    expect(await getPublicStoreBySlug(slugA, { bypassCache: true })).toBeNull();
    expect(await getPublicStoreBySlug(slugA, { previewBusinessId: ownerA.id })).not.toBeNull();

    // 5. Publish store & configure products
    const putPub = await putStoreSettingsRoute(
      reqFor("/api/store/settings", {
        method: "PUT",
        body: {
          store_name: "Sharma Hardware",
          slug: slugA,
          is_published: true,
          hero_image_url: heroUrl,
          hero_title: "Quality Tools",
          hero_subtitle: "Wholesale and retail hardware",
          primary_button_label: "See products",
          secondary_button_label: "Chat on WhatsApp",
          whatsapp_number: "919876543210",
          products_heading: "Our products",
        },
      })
    );
    expect(putPub.status).toBe(200);

    // Show visible item; inactive item rejected (400)
    const patchVis = await patchStoreProductRoute(
      reqFor(`/api/store/products/${visibleItemId}`, {
        method: "PATCH",
        body: { show_in_store: true, shop_description: "Heavy-duty steel chair", store_sort: 1 },
      }),
      { params: Promise.resolve({ itemId: visibleItemId }) }
    );
    expect(patchVis.status).toBe(200);

    const patchInact = await patchStoreProductRoute(
      reqFor(`/api/store/products/${inactiveItemId}`, {
        method: "PATCH",
        body: { show_in_store: true },
      }),
      { params: Promise.resolve({ itemId: inactiveItemId }) }
    );
    expect(patchInact.status).toBe(400);

    // Public store data returns ONLY visible active item and NO cost/stock numbers
    const publicStore = await getPublicStoreBySlug(slugA, { bypassCache: true });
    expect(publicStore).not.toBeNull();
    expect(publicStore!.products.length).toBe(1);
    expect(publicStore!.products[0].name).toBe("Steel Chair");
    expect(publicStore!.products[0].priceFormatted).toBe("₹1,200.00");
    expect(publicStore!.products[0].inStock).toBe(true);
    expect(JSON.stringify(publicStore)).not.toContain("700");
    expect(JSON.stringify(publicStore)).not.toContain(hiddenItemId);
    console.log("STORE_PUBLIC_DATA:", JSON.stringify(publicStore));

    // 6. Duplicate slug rejected (409), cross-business item edit rejected (404)
    mockActorId = ownerB.id;
    mockCookieBusinessId = null;
    const dupSlugRes = await putStoreSettingsRoute(
      reqFor("/api/store/settings", {
        method: "PUT",
        body: {
          store_name: "B Store",
          slug: slugA,
          is_published: true,
          hero_title: "Hi",
          primary_button_label: "See",
          secondary_button_label: "Chat",
          products_heading: "Products",
        },
      })
    );
    expect(dupSlugRes.status).toBe(409);

    const crossItemRes = await patchStoreProductRoute(
      reqFor(`/api/store/products/${visibleItemId}`, {
        method: "PATCH",
        body: { show_in_store: false },
      }),
      { params: Promise.resolve({ itemId: visibleItemId }) }
    );
    expect(crossItemRes.status).toBe(404);

    // 7. Staff read-only (200 GET, 403 PUT/PATCH/POST upload), Accountant can edit (200)
    mockActorId = staffA.id;
    mockCookieBusinessId = ownerA.id;
    expect((await getStoreSettingsRoute(reqFor("/api/store/settings"))).status).toBe(200);
    expect((await getStoreProductsRoute(reqFor("/api/store/products"))).status).toBe(200);
    expect((await putStoreSettingsRoute(reqFor("/api/store/settings", { method: "PUT", body: { store_name: "X", slug: slugA, is_published: true, hero_title: "X", primary_button_label: "X", secondary_button_label: "X", products_heading: "X" } }))).status).toBe(403);
    expect((await patchStoreProductRoute(reqFor(`/api/store/products/${visibleItemId}`, { method: "PATCH", body: { show_in_store: false } }), { params: Promise.resolve({ itemId: visibleItemId }) })).status).toBe(403);
    expect((await postStoreUploadRoute(reqFor("/api/store/upload", { method: "POST", formData: okFd }))).status).toBe(403);

    mockActorId = accountantA.id;
    expect((await patchStoreProductRoute(reqFor(`/api/store/products/${visibleItemId}`, { method: "PATCH", body: { store_sort: 2 } }), { params: Promise.resolve({ itemId: visibleItemId }) })).status).toBe(200);

    // 8. Audit rows exist (name-asserted)
    const audSet = await query<{ action: string }>(`SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'store.settings_updated'`, [ownerA.id]);
    const audProd = await query<{ action: string }>(`SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'item.update'`, [ownerA.id]);
    expect(audSet.rows[0]?.action).toBe("store.settings_updated");
    expect(audProd.rows[0]?.action).toBe("item.update");

    // 9. Trial balance, ledger, and stock IDENTICAL before and after all store actions
    const tbAfter = await getTrialBalanceFromLedger(ownerA.id, { asOf: "2026-08-20" });
    const ledCountAfter = Number((await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`, [ownerA.id])).rows[0].c);
    const stockAfter = (await query<{ id: string; stock_qty: string }>(`SELECT id, stock_qty::text FROM accounting_items WHERE user_id = $1 ORDER BY id`, [ownerA.id])).rows;
    expect(tbAfter.totals).toEqual(tbBefore.totals);
    expect(ledCountAfter).toBe(ledCountBefore);
    expect(stockAfter).toEqual(stockBefore);
    console.log(
      "STORE_FINANCIAL_INVARIANT_BEFORE_AFTER:",
      JSON.stringify({
        before: { tb: tbBefore.totals, ledCount: ledCountBefore, stock: stockBefore },
        after: { tb: tbAfter.totals, ledCount: ledCountAfter, stock: stockAfter },
      })
    );
  });
});
