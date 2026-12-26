"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { computeDocumentTotals } from "@/lib/project-metrics.mjs";
import { formatINR } from "@/lib/format";

export const emptyLine = () => ({ productId: "", description: "", quantity: 1, unit: "", unitPrice: "", taxPercent: 18 });

/**
 * Editable document lines with live totals.
 *
 * @param lines       [{ productId, description, quantity, unit, unitPrice, taxPercent }]
 * @param onChange    (lines) => void
 * @param products    catalogue for the product picker (optional)
 * @param priceField  "salesPrice" for invoices, "costPrice" for vendor bills
 */
export default function LinesEditor({ lines, onChange, products = [], priceField = "salesPrice" }) {
  const totals = computeDocumentTotals(
    lines.map((l) => ({ quantity: l.quantity || 0, unitPrice: l.unitPrice || 0, taxPercent: l.taxPercent || 0 }))
  );

  const update = (index, patch) => onChange(lines.map((l, i) => (i === index ? { ...l, ...patch } : l)));

  const pickProduct = (index, productId) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return update(index, { productId: "" });
    update(index, {
      productId,
      description: lines[index].description || product.name,
      unit: product.unit || lines[index].unit,
      unitPrice: product[priceField] ?? product.salesPrice ?? lines[index].unitPrice,
      taxPercent: product.taxPercent ?? lines[index].taxPercent,
    });
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-muted/50 text-left font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Item</th>
              <th className="w-20 px-3 py-2 font-medium">Qty</th>
              <th className="w-24 px-3 py-2 font-medium">Unit</th>
              <th className="w-32 px-3 py-2 font-medium">Unit price</th>
              <th className="w-20 px-3 py-2 font-medium">Tax %</th>
              <th className="w-32 px-3 py-2 text-right font-medium">Amount</th>
              <th className="w-10 px-2 py-2"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={index} className="border-t border-border align-top">
                <td className="space-y-1.5 px-3 py-2">
                  {products.length > 0 && (
                    <select
                      aria-label={`Product for line ${index + 1}`}
                      value={line.productId || ""}
                      onChange={(e) => pickProduct(index, e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value="">Custom item</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}{p.sku ? ` (${p.sku})` : ""}
                        </option>
                      ))}
                    </select>
                  )}
                  <Input
                    aria-label={`Description for line ${index + 1}`}
                    placeholder="Description"
                    value={line.description}
                    onChange={(e) => update(index, { description: e.target.value })}
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    aria-label={`Quantity for line ${index + 1}`}
                    type="number"
                    min="0"
                    step="any"
                    value={line.quantity}
                    onChange={(e) => update(index, { quantity: e.target.value })}
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    aria-label={`Unit for line ${index + 1}`}
                    placeholder="hour"
                    value={line.unit || ""}
                    onChange={(e) => update(index, { unit: e.target.value })}
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    aria-label={`Unit price for line ${index + 1}`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.unitPrice}
                    onChange={(e) => update(index, { unitPrice: e.target.value })}
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    aria-label={`Tax percent for line ${index + 1}`}
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={line.taxPercent}
                    onChange={(e) => update(index, { taxPercent: e.target.value })}
                  />
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums">{formatINR(totals.lines[index]?.amount)}</td>
                <td className="px-2 py-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove line ${index + 1}`}
                    disabled={lines.length === 1}
                    onClick={() => onChange(lines.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col-reverse items-start justify-between gap-4 sm:flex-row">
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...lines, emptyLine()])}>
          <Plus className="mr-1 h-4 w-4" /> Add line
        </Button>
        <dl className="w-full space-y-1 text-sm sm:w-64">
          <div className="flex justify-between text-muted-foreground">
            <dt>Subtotal</dt>
            <dd className="font-mono tabular-nums">{formatINR(totals.subtotal)}</dd>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <dt>Tax</dt>
            <dd className="font-mono tabular-nums">{formatINR(totals.taxTotal)}</dd>
          </div>
          <div className="flex justify-between border-t border-border pt-1 text-base font-semibold">
            <dt>Total</dt>
            <dd className="font-mono tabular-nums">{formatINR(totals.total)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
