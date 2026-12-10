import { describe, expect, it } from "vitest";
import { replayMovements, type ReplayMovementInput } from "../valuation";

function mkMov(
  id: string,
  date: string,
  source_type: ReplayMovementInput["source_type"],
  qty_change: string,
  value_paise: number,
  created_at?: string
): ReplayMovementInput {
  return {
    id,
    source_type,
    source_id: null,
    movement_date: date,
    created_at: created_at || `${date}T10:00:00Z`,
    qty_change,
    value_paise,
  };
}

describe("replayMovements (weighted average cost)", () => {
  it("computes weighted average example: 10@100 + 10@120, sell 5 = 55000 paise", () => {
    const res = replayMovements(
      [
        mkMov("m1", "2026-04-01", "bill", "10.000", 100000),
        mkMov("m2", "2026-04-02", "bill", "10.000", 120000),
        mkMov("m3", "2026-04-03", "invoice", "-5.000", 0),
      ],
      0
    );

    expect(res.movements[2].value_paise).toBe(55000);
    expect(res.movements[2].cost_estimated).toBe(false);
    expect(res.qty_on_hand_milli).toBe(15000);
    expect(res.value_on_hand_paise).toBe(165000);
    expect(res.average_cost_paise).toBe(11000);
    expect(res.has_estimated).toBe(false);
  });

  it("sale that empties stock leaves value_on_hand_paise at exactly zero", () => {
    const res = replayMovements(
      [
        mkMov("m1", "2026-04-01", "bill", "3.000", 10000), // 3333.333... per unit
        mkMov("m2", "2026-04-02", "invoice", "-1.000", 0), // 3333 paise
        mkMov("m3", "2026-04-03", "invoice", "-2.000", 0), // remainder 6667 paise
      ],
      0
    );

    expect(res.movements[1].value_paise).toBe(3333);
    expect(res.movements[2].value_paise).toBe(6667);
    expect(res.qty_on_hand_milli).toBe(0);
    expect(res.value_on_hand_paise).toBe(0);
    expect(res.average_cost_paise).toBeNull();
  });

  it("sale before purchase is estimated then corrected when bill arrives on/before sale date", () => {
    const saleBeforePurchase = replayMovements(
      [mkMov("m1", "2026-04-05", "invoice", "-2.000", 0)],
      9000
    );
    expect(saleBeforePurchase.movements[0].value_paise).toBe(18000);
    expect(saleBeforePurchase.movements[0].cost_estimated).toBe(true);
    expect(saleBeforePurchase.has_estimated).toBe(true);

    const afterBillArrives = replayMovements(
      [
        mkMov("m1", "2026-04-05", "invoice", "-2.000", 0),
        mkMov("m2", "2026-04-04", "bill", "5.000", 50000),
      ],
      9000
    );
    expect(afterBillArrives.movements[0].source_type).toBe("bill");
    expect(afterBillArrives.movements[1].value_paise).toBe(20000);
    expect(afterBillArrives.movements[1].cost_estimated).toBe(false);
    expect(afterBillArrives.has_estimated).toBe(false);
    expect(afterBillArrives.value_on_hand_paise).toBe(30000);
  });

  it("backdated bill changes later sale cost", () => {
    const beforeBackdate = replayMovements(
      [
        mkMov("m1", "2026-04-05", "bill", "10.000", 100000),
        mkMov("m2", "2026-04-10", "invoice", "-4.000", 0),
      ],
      0
    );
    expect(beforeBackdate.movements[1].value_paise).toBe(40000);

    const afterBackdate = replayMovements(
      [
        mkMov("m1", "2026-04-05", "bill", "10.000", 100000),
        mkMov("m2", "2026-04-10", "invoice", "-4.000", 0),
        mkMov("m3", "2026-04-02", "bill", "10.000", 200000),
      ],
      0
    );
    expect(afterBackdate.movements[2].value_paise).toBe(60000);
    expect(afterBackdate.value_on_hand_paise).toBe(240000);
  });

  it("handles fractional quantities (0.333)", () => {
    const res = replayMovements(
      [
        mkMov("m1", "2026-04-01", "bill", "1.000", 10000),
        mkMov("m2", "2026-04-02", "invoice", "-0.333", 0),
        mkMov("m3", "2026-04-03", "invoice", "-0.667", 0),
      ],
      0
    );

    expect(res.movements[1].value_paise).toBe(3330);
    expect(res.movements[2].value_paise).toBe(6670);
    expect(res.qty_on_hand_milli).toBe(0);
    expect(res.value_on_hand_paise).toBe(0);
  });

  it("never loses or invents a paisa across 50 seeded random sequences", () => {
    // Deterministic LCG PRNG
    let seed = 20261206;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed;
    };

    for (let trial = 0; trial < 50; trial++) {
      const movs: ReplayMovementInput[] = [];
      let totalInValue = 0;
      let runningQtyMilli = 0;

      for (let step = 0; step < 25; step++) {
        const day = String(1 + (step % 28)).padStart(2, "0");
        const date = `2026-04-${day}`;
        const doBuy = runningQtyMilli < 1000 || nextRand() % 2 === 0;
        if (doBuy) {
          const qtyMilli = 100 + (nextRand() % 9000);
          const valuePaise = 1 + (nextRand() % 50000);
          totalInValue += valuePaise;
          runningQtyMilli += qtyMilli;
          movs.push(
            mkMov(
              `m-${trial}-${step}`,
              date,
              "bill",
              (qtyMilli / 1000).toFixed(3),
              valuePaise,
              `${date}T10:00:${String(step).padStart(2, "0")}Z`
            )
          );
        } else {
          const sellMilli =
            step === 24
              ? runningQtyMilli
              : 1 + (nextRand() % runningQtyMilli);
          runningQtyMilli -= sellMilli;
          movs.push(
            mkMov(
              `m-${trial}-${step}`,
              date,
              "invoice",
              `-${(sellMilli / 1000).toFixed(3)}`,
              0,
              `${date}T10:00:${String(step).padStart(2, "0")}Z`
            )
          );
        }
      }

      // Also empty remaining stock at the end
      if (runningQtyMilli > 0) {
        movs.push(
          mkMov(
            `m-${trial}-final`,
            "2026-04-30",
            "invoice",
            `-${(runningQtyMilli / 1000).toFixed(3)}`,
            0
          )
        );
      }

      const res = replayMovements(movs, 5000);
      const totalOutValue = res.movements
        .filter((m) => m.qty_milli < 0)
        .reduce((acc, m) => acc + m.value_paise, 0);

      expect(totalInValue - totalOutValue).toBe(res.value_on_hand_paise);
      expect(res.qty_on_hand_milli).toBe(0);
      expect(res.value_on_hand_paise).toBe(0);
    }
  });
});
