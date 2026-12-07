import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ default: {} }));

const { paidSoFar, priceLines, statusAfterPayments } = await import("@/lib/documents");

describe("priceLines", () => {
  it("drops empty lines and recomputes totals on the server", () => {
    const result = priceLines([
      { description: "Design", quantity: 2, unitPrice: 1000, taxPercent: 18, amount: 1 }, // browser's amount is ignored
      { description: "", unitPrice: 5 }, // no description or product
      { description: "Refund?", unitPrice: -50 }, // negative price
      null,
      { productId: "p1", unitPrice: "250", taxPercent: "" },
    ]);
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0]).toMatchObject({ description: "Design", quantity: 2, unitPrice: 1000, taxPercent: 18, amount: 2000 });
    expect(result.lines[1]).toMatchObject({ productId: "p1", description: null, quantity: 1, taxPercent: 0, amount: 250 });
    expect(result.subtotal).toBe(2250);
    expect(result.taxTotal).toBe(360);
    expect(result.total).toBe(2610);
  });

  it("trims over-long text", () => {
    const [line] = priceLines([{ description: "x".repeat(900), unit: "u".repeat(90), unitPrice: 1 }]).lines;
    expect(line.description).toHaveLength(500);
    expect(line.unit).toHaveLength(30);
  });
});

describe("payments", () => {
  it("adds up what has been paid", () => {
    expect(paidSoFar([{ amount: "100.10" }, { amount: 0.2 }])).toBe(100.3);
    expect(paidSoFar()).toBe(0);
  });

  it("moves a document between unpaid, partly paid and paid", () => {
    expect(statusAfterPayments(500, [], "SENT")).toBe("SENT");
    expect(statusAfterPayments(500, [{ amount: 200 }], "SENT")).toBe("PARTIAL");
    expect(statusAfterPayments(500, [{ amount: 200 }, { amount: 300 }], "CONFIRMED")).toBe("PAID");
  });
});
