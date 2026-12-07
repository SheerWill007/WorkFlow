import { describe, expect, it } from "vitest";
import {
  computeDocumentTotals,
  computeProgress,
  computeProjectFinancials,
  paymentStatus,
  round2,
  timesheetCost,
  toNumber,
} from "@/lib/project-metrics.mjs";

describe("toNumber and round2", () => {
  it("turns Decimal-like values into numbers", () => {
    expect(toNumber("12.50")).toBe(12.5);
    expect(toNumber({ toString: () => "3.2", valueOf: () => 3.2 })).toBe(3.2);
    expect(toNumber(null)).toBe(0);
    expect(toNumber("")).toBe(0);
    expect(toNumber("abc")).toBe(0);
  });

  it("rounds to paise without float drift", () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(1.005)).toBe(1.01);
    expect(round2("19.999")).toBe(20);
  });
});

describe("timesheetCost", () => {
  it("prefers the stored amount, then the rate snapshot, then the user's rate", () => {
    expect(timesheetCost({ hours: 2, amount: 999, rate: 10, user: { hourlyRate: 5 } })).toBe(999);
    expect(timesheetCost({ hours: 2, rate: 1200, user: { hourlyRate: 5 } })).toBe(2400);
    expect(timesheetCost({ hours: 3, user: { hourlyRate: "800" } })).toBe(2400);
    expect(timesheetCost({ hours: 3 })).toBe(0);
  });
});

describe("computeProjectFinancials", () => {
  const data = {
    salesOrders: [
      { status: "CONFIRMED", total: "500000" },
      { status: "DONE", total: 120000 },
      { status: "DRAFT", total: 999999 },
      { status: "CANCELLED", total: 50000 },
    ],
    purchaseOrders: [
      { status: "CONFIRMED", total: 100000 },
      { status: "DRAFT", total: 70000 },
    ],
    vendorBills: [
      { status: "CONFIRMED", total: 40000, purchaseOrderId: "po-1" }, // already counted through its PO
      { status: "PAID", total: 25000, purchaseOrderId: null },
      { status: "DRAFT", total: 9000, purchaseOrderId: null },
      { status: "CANCELLED", total: 9000, purchaseOrderId: null },
    ],
    expenses: [
      { approved: true, amount: 15000 },
      { approved: false, amount: 80000 },
    ],
    timesheets: [
      { hours: 100, rate: 1500 },
      { hours: 10, amount: 2000 },
    ],
  };

  it("counts only confirmed revenue and real costs", () => {
    const f = computeProjectFinancials(data);
    expect(f.revenue).toBe(620000);
    expect(f.breakdown).toEqual({ purchases: 100000, vendorBills: 25000, expenses: 15000, labour: 152000 });
    expect(f.cost).toBe(292000);
    expect(f.profit).toBe(328000);
  });

  it("is zero for an empty project", () => {
    expect(computeProjectFinancials()).toMatchObject({ revenue: 0, cost: 0, profit: 0 });
  });

  it("can go negative", () => {
    expect(computeProjectFinancials({ expenses: [{ approved: true, amount: 10 }] }).profit).toBe(-10);
  });
});

describe("computeProgress", () => {
  it("is the share of tasks that are done", () => {
    expect(computeProgress([])).toBe(0);
    expect(computeProgress([{ status: "DONE" }, { status: "NEW" }, { status: "BLOCKED" }])).toBe(33);
    expect(computeProgress([{ status: "DONE" }, { status: "DONE" }])).toBe(100);
  });
});

describe("computeDocumentTotals", () => {
  it("prices lines and adds tax per line", () => {
    const { lines, subtotal, taxTotal, total } = computeDocumentTotals([
      { quantity: 3, unitPrice: "333.33", taxPercent: 18 },
      { quantity: "2", unitPrice: 50 },
      { unitPrice: 10, taxPercent: 5 }, // quantity defaults to 1
    ]);
    expect(lines.map((l) => l.amount)).toEqual([999.99, 100, 10]);
    expect(subtotal).toBe(1109.99);
    expect(taxTotal).toBe(180.5); // 180.00 + 0 + 0.50
    expect(total).toBe(1290.49);
  });
});

describe("paymentStatus", () => {
  it("is PAID in full, PARTIAL in part, or null when nothing is paid", () => {
    expect(paymentStatus(1000, 0)).toBeNull();
    expect(paymentStatus(1000, 400)).toBe("PARTIAL");
    expect(paymentStatus(1000, 1000)).toBe("PAID");
    expect(paymentStatus("1000.00", 999.996)).toBe("PAID");
    expect(paymentStatus(1000, 1200)).toBe("PAID");
  });
});
