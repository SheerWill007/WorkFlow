import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { applyEnvFallbacks } from "./env-fallbacks.mjs";

/**
 * Outgoing email.
 *
 * With SMTP configured (SMTP_HOST or Gmail via SMTP_USER/SMTP_PASS) mail is sent for real.
 * Without it, development prints each message to the server console so links
 * (password resets, approvals) still work; production logs a warning and skips it.
 *
 * EMAIL_OUTBOX_DIR (end-to-end tests only): write each unsent message to that folder
 * as JSON instead, so a test can open the link inside it.
 */

const BRAND = "#e2500e";

export function isEmailConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

/** Absolute URL of the app, for links inside emails. */
export function appUrl(pathname = "/") {
  applyEnvFallbacks();
  const base =
    process.env.NEXTAUTH_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
  return new URL(pathname, base).toString();
}

function createTransporter() {
  const auth = { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS };
  if (process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT || 587);
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
      auth,
    });
  }
  return nodemailer.createTransport({ service: "gmail", auth });
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const inr = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Shared HTML frame. `body` is trusted HTML built by the helpers below. */
function layout({ title, body, cta }) {
  const button = cta
    ? `<p style="margin:28px 0 8px"><a href="${escapeHtml(cta.url)}" style="background:${BRAND};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;display:inline-block">${escapeHtml(cta.label)}</a></p>`
    : "";
  return `<!DOCTYPE html>
<html><body style="margin:0;background:#f5f6f3;font-family:Inter,Arial,sans-serif;color:#121417">
  <div style="max-width:560px;margin:0 auto;padding:32px 20px">
    <p style="font-weight:700;font-size:18px;margin:0 0 24px">One<span style="color:${BRAND}">Flow</span></p>
    <div style="background:#ffffff;border:1px solid rgba(18,20,23,.09);border-radius:14px;padding:28px">
      <h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(title)}</h1>
      ${body}
      ${button}
    </div>
    <p style="color:rgba(18,20,23,.5);font-size:12px;margin:20px 0 0">Sent by OneFlow · Plan to bill in one place</p>
  </div>
</body></html>`;
}

/** Send one email. Returns { success, delivered } and never throws. */
export async function sendEmail({ to, subject, html, text }) {
  if (!to) return { success: false, delivered: false, error: "No recipient" };

  if (!isEmailConfigured()) {
    if (process.env.EMAIL_OUTBOX_DIR) {
      const dir = path.resolve(process.env.EMAIL_OUTBOX_DIR);
      await mkdir(dir, { recursive: true });
      const file = path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
      await writeFile(file, JSON.stringify({ to, subject, text, html, at: new Date().toISOString() }, null, 2));
      return { success: true, delivered: false };
    }
    if (process.env.NODE_ENV === "production") {
      console.warn(`[email] Not sent ("${subject}"): SMTP is not configured.`);
      return { success: false, delivered: false, error: "SMTP not configured" };
    }
    console.info(
      `\n──── [email preview: SMTP not configured] ────\nTo: ${to}\nSubject: ${subject}\n\n${text}\n──────────────────────────────────────────────\n`
    );
    return { success: true, delivered: false };
  }

  try {
    const sender = process.env.SMTP_FROM || process.env.SMTP_USER;
    const info = await createTransporter().sendMail({ from: `"OneFlow" <${sender}>`, to, subject, text, html });
    return { success: true, delivered: true, messageId: info.messageId };
  } catch (error) {
    console.error("[email] Send failed:", error.message);
    return { success: false, delivered: false, error: error.message };
  }
}

export async function sendInvoiceEmail({
  customerName,
  customerEmail,
  invoiceNumber,
  invoiceDate,
  dueDate,
  lines = [],
  subtotal,
  taxTotal,
  total,
}) {
  const date = (d) => (d ? new Date(d).toLocaleDateString("en-IN") : "N/A");
  const rows = lines
    .map(
      (l) => `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee">${escapeHtml(l.description)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">${Number(l.quantity)} × ${inr(l.unitPrice)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">${inr(l.amount)}</td>
      </tr>`
    )
    .join("");
  const html = layout({
    title: `Invoice ${invoiceNumber}`,
    body: `<p>Dear ${escapeHtml(customerName)},</p>
      <p>Please find your invoice below. Invoice date ${date(invoiceDate)}, due ${date(dueDate)}.</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin:16px 0">${rows}</table>
      <p style="text-align:right;margin:4px 0">Subtotal ${inr(subtotal)}</p>
      <p style="text-align:right;margin:4px 0">Tax ${inr(taxTotal)}</p>
      <p style="text-align:right;margin:8px 0;font-size:18px;font-weight:700;color:${BRAND}">Total ${inr(total)}</p>
      <p>Please quote <strong>${escapeHtml(invoiceNumber)}</strong> with your payment.</p>`,
  });
  const text = `Dear ${customerName},

Invoice ${invoiceNumber} (dated ${date(invoiceDate)}, due ${date(dueDate)})

${lines.map((l) => `- ${l.description}: ${Number(l.quantity)} x ${inr(l.unitPrice)} = ${inr(l.amount)}`).join("\n")}

Subtotal: ${inr(subtotal)}
Tax: ${inr(taxTotal)}
Total: ${inr(total)}

Please quote ${invoiceNumber} with your payment.`;
  const result = await sendEmail({ to: customerEmail, subject: `Invoice ${invoiceNumber} from OneFlow`, html, text });
  return { ...result, recipient: customerEmail };
}

export async function sendPasswordResetEmail({ to, name, resetUrl }) {
  const html = layout({
    title: "Reset your password",
    body: `<p>Hi ${escapeHtml(name || "there")},</p>
      <p>Someone asked to reset the password for your OneFlow account. The link below works once and expires in 1 hour.</p>
      <p>If this wasn't you, you can ignore this email; your password won't change.</p>`,
    cta: { label: "Choose a new password", url: resetUrl },
  });
  const text = `Hi ${name || "there"},

Reset your OneFlow password (link works once, expires in 1 hour):
${resetUrl}

If this wasn't you, ignore this email.`;
  return sendEmail({ to, subject: "Reset your OneFlow password", html, text });
}

export async function sendAccountApprovedEmail({ to, name }) {
  const url = appUrl("/login");
  const html = layout({
    title: "Your account is approved",
    body: `<p>Hi ${escapeHtml(name || "there")},</p><p>An admin approved your OneFlow account. You can sign in now.</p>`,
    cta: { label: "Sign in", url },
  });
  return sendEmail({ to, subject: "Your OneFlow account is approved", html, text: `Hi ${name || "there"},\n\nAn admin approved your OneFlow account. Sign in: ${url}` });
}

export async function sendApprovalRequestEmail({ to, name, documentLabel, number, total, requestedBy, path }) {
  const url = appUrl(path);
  const html = layout({
    title: `${documentLabel} ${number} needs approval`,
    body: `<p>Hi ${escapeHtml(name || "there")},</p>
      <p>${escapeHtml(requestedBy || "A teammate")} submitted ${escapeHtml(documentLabel.toLowerCase())} <strong>${escapeHtml(number)}</strong> for ${inr(total)}.</p>`,
    cta: { label: "Review it", url },
  });
  return sendEmail({
    to,
    subject: `${documentLabel} ${number} needs your approval`,
    html,
    text: `Hi ${name || "there"},\n\n${requestedBy || "A teammate"} submitted ${documentLabel.toLowerCase()} ${number} for ${inr(total)}.\nReview it: ${url}`,
  });
}

export async function sendExpenseDecisionEmail({ to, name, description, amount, approved }) {
  const verdict = approved ? "approved" : "rejected";
  const url = appUrl("/dashboard/expenses");
  const html = layout({
    title: `Expense ${verdict}`,
    body: `<p>Hi ${escapeHtml(name || "there")},</p><p>Your expense "${escapeHtml(description || "Expense")}" for ${inr(amount)} was ${verdict}.</p>`,
    cta: { label: "View expenses", url },
  });
  return sendEmail({
    to,
    subject: `Your expense was ${verdict}`,
    html,
    text: `Hi ${name || "there"},\n\nYour expense "${description || "Expense"}" for ${inr(amount)} was ${verdict}.\n${url}`,
  });
}

/** Check the SMTP connection (used by admin diagnostics). */
export async function testEmailConfig() {
  if (!isEmailConfigured()) return false;
  try {
    await createTransporter().verify();
    return true;
  } catch (error) {
    console.error("[email] SMTP check failed:", error.message);
    return false;
  }
}
