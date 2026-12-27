import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createCatalogSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("patient"),
    fullName: z.string().trim().min(1, "Patient name is required").max(160),
    phone: z.string().trim().max(40).nullable().optional(),
    age: z.number().int().min(0).max(130).nullable().optional(),
    gender: z.string().trim().max(20).nullable().optional(),
    bloodGroup: z.string().trim().max(12).nullable().optional(),
    allergies: z.string().trim().max(400).nullable().optional(),
  }),
  z.object({
    kind: z.literal("doctor"),
    name: z.string().trim().min(1, "Doctor name is required").max(160),
    specialization: z.string().trim().max(120).default("General Physician"),
    regNumber: z.string().trim().max(80).nullable().optional(),
    consultationFee: z.number().min(0).max(1000000).default(300),
  }),
  z.object({
    kind: z.literal("test"),
    testCode: z.string().trim().min(1, "Test code is required").max(40),
    testName: z.string().trim().min(1, "Test name is required").max(160),
    category: z.string().trim().max(60).default("Pathology"),
    sampleType: z.string().trim().max(60).default("Blood"),
    normalRange: z.string().trim().max(120).nullable().optional(),
    unit: z.string().trim().max(40).nullable().optional(),
    price: z.number().min(0).max(1000000).default(0),
    gstRate: z.number().min(0).max(28).default(0),
  }),
]);

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const [patientsRes, doctorsRes, testsRes] = await Promise.all([
    query(
      `SELECT * FROM accounting_clinic_patients WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`,
      [authResult.businessId]
    ),
    query(
      `SELECT * FROM accounting_clinic_doctors WHERE user_id = $1 ORDER BY name ASC`,
      [authResult.businessId]
    ),
    query(
      `SELECT * FROM accounting_clinic_tests WHERE user_id = $1 ORDER BY category ASC, test_name ASC`,
      [authResult.businessId]
    ),
  ]);

  return NextResponse.json({
    success: true,
    patients: patientsRes.rows,
    doctors: doctorsRes.rows.map((d) => ({
      ...d,
      consultation_fee: Number(d.consultation_fee),
    })),
    tests: testsRes.rows.map((t) => ({
      ...t,
      price: Number(t.price),
      gst_rate: Number(t.gst_rate),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createCatalogSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid payload");
  }

  const d = parsed.data;

  try {
    if (d.kind === "patient") {
      const patient = await withTransaction(async (client) => {
        const cntRes = await client.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM accounting_clinic_patients WHERE user_id = $1`,
          [authResult.businessId]
        );
        const code = `PAT-${String(Number(cntRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;
        const ins = await client.query(
          `INSERT INTO accounting_clinic_patients
             (user_id, patient_code, full_name, phone, age, gender, blood_group, allergies)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING *`,
          [
            authResult.businessId,
            code,
            d.fullName,
            d.phone ?? null,
            d.age ?? null,
            d.gender ?? null,
            d.bloodGroup ?? null,
            d.allergies ?? null,
          ]
        );
        return ins.rows[0];
      });
      return NextResponse.json({ success: true, patient }, { status: 201 });
    }

    if (d.kind === "doctor") {
      const ins = await query(
        `INSERT INTO accounting_clinic_doctors
           (user_id, name, specialization, reg_number, consultation_fee)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [authResult.businessId, d.name, d.specialization, d.regNumber ?? null, d.consultationFee]
      );
      return NextResponse.json(
        {
          success: true,
          doctor: { ...ins.rows[0], consultation_fee: Number(ins.rows[0].consultation_fee) },
        },
        { status: 201 }
      );
    }

    const ins = await query(
      `INSERT INTO accounting_clinic_tests
         (user_id, test_code, test_name, category, sample_type, normal_range, unit, price, gst_rate)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        authResult.businessId,
        d.testCode.toUpperCase(),
        d.testName,
        d.category,
        d.sampleType,
        d.normalRange ?? null,
        d.unit ?? null,
        d.price,
        d.gstRate,
      ]
    );
    return NextResponse.json(
      {
        success: true,
        test: {
          ...ins.rows[0],
          price: Number(ins.rows[0].price),
          gst_rate: Number(ins.rows[0].gst_rate),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return badRequest("Code already exists");
    }
    throw err;
  }
}

const patchCatalogSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("patient"),
    id: uuidSchema,
    fullName: z.string().trim().min(1).max(160).optional(),
    phone: z.string().trim().max(40).nullable().optional(),
    age: z.number().int().min(0).max(130).nullable().optional(),
    allergies: z.string().trim().max(400).nullable().optional(),
  }),
  z.object({
    kind: z.literal("doctor"),
    id: uuidSchema,
    name: z.string().trim().min(1).max(160).optional(),
    specialization: z.string().trim().max(120).optional(),
    regNumber: z.string().trim().max(80).nullable().optional(),
    consultationFee: z.number().min(0).max(1000000).optional(),
  }),
  z.object({
    kind: z.literal("test"),
    id: uuidSchema,
    testName: z.string().trim().min(1).max(160).optional(),
    normalRange: z.string().trim().max(120).nullable().optional(),
    unit: z.string().trim().max(40).nullable().optional(),
    price: z.number().min(0).max(1000000).optional(),
  }),
]);

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchCatalogSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid update payload");
  }

  const d = parsed.data;
  if (d.kind === "patient") {
    const res = await query(
      `UPDATE accounting_clinic_patients
       SET full_name = COALESCE($1, full_name),
           phone = COALESCE($2, phone),
           age = COALESCE($3, age),
           allergies = COALESCE($4, allergies),
           updated_at = NOW()
       WHERE id = $5 AND user_id = $6
       RETURNING *`,
      [
        d.fullName ?? null,
        d.phone === undefined ? null : d.phone,
        d.age === undefined ? null : d.age,
        d.allergies === undefined ? null : d.allergies,
        d.id,
        authResult.businessId,
      ]
    );
    if (res.rows.length === 0) return notFound("Patient not found");
    return NextResponse.json({ success: true, patient: res.rows[0] });
  }

  if (d.kind === "doctor") {
    const res = await query(
      `UPDATE accounting_clinic_doctors
       SET name = COALESCE($1, name),
           specialization = COALESCE($2, specialization),
           reg_number = COALESCE($3, reg_number),
           consultation_fee = COALESCE($4, consultation_fee)
       WHERE id = $5 AND user_id = $6
       RETURNING *`,
      [
        d.name ?? null,
        d.specialization ?? null,
        d.regNumber === undefined ? null : d.regNumber,
        d.consultationFee ?? null,
        d.id,
        authResult.businessId,
      ]
    );
    if (res.rows.length === 0) return notFound("Doctor not found");
    return NextResponse.json({
      success: true,
      doctor: { ...res.rows[0], consultation_fee: Number(res.rows[0].consultation_fee) },
    });
  }

  const res = await query(
    `UPDATE accounting_clinic_tests
     SET test_name = COALESCE($1, test_name),
         normal_range = COALESCE($2, normal_range),
         unit = COALESCE($3, unit),
         price = COALESCE($4, price)
     WHERE id = $5 AND user_id = $6
     RETURNING *`,
    [
      d.testName ?? null,
      d.normalRange === undefined ? null : d.normalRange,
      d.unit === undefined ? null : d.unit,
      d.price ?? null,
      d.id,
      authResult.businessId,
    ]
  );
  if (res.rows.length === 0) return notFound("Test not found");
  return NextResponse.json({
    success: true,
    test: { ...res.rows[0], price: Number(res.rows[0].price), gst_rate: Number(res.rows[0].gst_rate) },
  });
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind");
  const parsedId = uuidSchema.safeParse(searchParams.get("id"));
  if (!parsedId.success) return badRequest("Valid id is required");

  if (kind === "doctor") {
    const del = await query(
      `DELETE FROM accounting_clinic_doctors WHERE id = $1 AND user_id = $2 RETURNING id`,
      [parsedId.data, authResult.businessId]
    );
    if (del.rows.length === 0) return notFound("Doctor not found");
    return NextResponse.json({ success: true });
  }

  if (kind === "test") {
    const del = await query(
      `DELETE FROM accounting_clinic_tests WHERE id = $1 AND user_id = $2 RETURNING id`,
      [parsedId.data, authResult.businessId]
    );
    if (del.rows.length === 0) return notFound("Test not found");
    return NextResponse.json({ success: true });
  }

  return badRequest("Invalid kind");
}
