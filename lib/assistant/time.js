/**
 * Calendar dates for the assistant, in the company's timezone.
 * Dates picked in OneFlow's forms are stored as UTC midnight of that day, so
 * "a day" here is a UTC-midnight boundary of the local calendar date.
 */

export const APP_TIMEZONE = process.env.APP_TIMEZONE || "Asia/Kolkata";

/** Today's date (yyyy-mm-dd) in the app's timezone. */
export function todayInAppTz() {
  return new Date().toLocaleDateString("en-CA", { timeZone: APP_TIMEZONE });
}

/** yyyy-mm-dd → Date at UTC midnight. */
export function dateOnly(ymd) {
  return new Date(`${ymd}T00:00:00Z`);
}

/** Start of today, as stored dates compare. */
export function startOfToday() {
  return dateOnly(todayInAppTz());
}

/** First day of the current month (yyyy-mm-dd). */
export function monthStartInAppTz() {
  return `${todayInAppTz().slice(0, 7)}-01`;
}

export const DAY_MS = 24 * 60 * 60 * 1000;
