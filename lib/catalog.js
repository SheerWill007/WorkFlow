/**
 * Input checks for customers/vendors (partners) and products.
 * Each returns { data } ready for Prisma, or { error } with a message for the user.
 */

const PARTNER_TYPES = ["CUSTOMER", "VENDOR", "BOTH"];

export function partnerInput(body, { partial = false } = {}) {
  const data = {};
  if (!partial || body.name !== undefined) {
    const name = String(body.name ?? "").trim();
    if (name.length < 2) return { error: "Name must be at least 2 characters" };
    data.name = name.slice(0, 120);
  }
  if (body.type !== undefined) {
    const type = String(body.type).toUpperCase();
    if (!PARTNER_TYPES.includes(type)) return { error: "Type must be customer, vendor or both" };
    data.type = type;
  }
  if (body.email !== undefined) {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email" };
    data.email = email || null;
  }
  for (const key of ["contactName", "phone", "address"]) {
    if (body[key] !== undefined) data[key] = String(body[key] ?? "").trim().slice(0, 300) || null;
  }
  return { data };
}

function money(value, label) {
  if (value === undefined) return { skip: true };
  if (value === null || value === "") return { value: null };
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return { error: `${label} must be a positive number` };
  return { value: Math.round(n * 100) / 100 };
}

export function productInput(body, { partial = false } = {}) {
  const data = {};
  if (!partial || body.name !== undefined) {
    const name = String(body.name ?? "").trim();
    if (name.length < 2) return { error: "Name must be at least 2 characters" };
    data.name = name.slice(0, 120);
  }
  if (body.sku !== undefined) {
    const sku = String(body.sku ?? "").trim().toUpperCase();
    if (sku && !/^[A-Z0-9_-]{2,30}$/.test(sku)) return { error: "SKU can use letters, numbers, - and _ (2–30 characters)" };
    data.sku = sku || null;
  }
  for (const key of ["description", "unit"]) {
    if (body[key] !== undefined) data[key] = String(body[key] ?? "").trim().slice(0, key === "unit" ? 30 : 500) || null;
  }
  for (const [key, label] of [
    ["salesPrice", "Sales price"],
    ["costPrice", "Cost price"],
    ["taxPercent", "Tax"],
  ]) {
    const r = money(body[key], label);
    if (r.error) return { error: r.error };
    if (!r.skip) data[key] = r.value;
  }
  if (data.taxPercent !== undefined && data.taxPercent !== null && data.taxPercent > 100) {
    return { error: "Tax can't be more than 100%" };
  }
  return { data };
}
