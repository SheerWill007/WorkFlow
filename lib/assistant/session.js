import Anthropic from "@anthropic-ai/sdk";
import { assistantClient } from "./client";
import { runAssistantTool } from "./tools";
import { APP_TIMEZONE } from "./time";

const ROLE_NOTES = {
  ADMIN: "They are an admin and can see everything.",
  PROJECT_MANAGER: "They manage projects; they see the projects they manage or belong to, and approve expenses and orders.",
  TEAM_MEMBER: "They are on project teams; they see their own tasks, hours and expenses and the projects they belong to.",
  SALES: "They work in sales: sales orders, customers and invoices.",
  FINANCE: "They work in finance: invoices, vendor bills, payments, purchase orders and expenses.",
};

export { todayInAppTz } from "./time";

/** The context the assistant gets at the start of a conversation (and when the date changes). */
export function contextMessage(user, date) {
  const long = new Date(`${date}T12:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return [
    `Today is ${long} (${date}, ${APP_TIMEZONE}).`,
    `You're talking to ${user.name || user.email} (${user.email}), role: ${user.role.replace("_", " ").toLowerCase()}.`,
    ROLE_NOTES[user.role] ?? "",
  ].join(" ");
}

/**
 * Answer any custom tool calls the session is still waiting on (for example after
 * the browser disconnected mid-answer), so a new message can be sent.
 */
export async function settlePendingToolCalls(sessionId, user) {
  const client = assistantClient();
  const uses = new Map();
  const answered = new Set();
  for await (const ev of client.beta.sessions.events.list(sessionId, { types: ["agent.custom_tool_use", "user.custom_tool_result"] })) {
    if (ev.type === "agent.custom_tool_use") uses.set(ev.id, ev);
    else if (ev.type === "user.custom_tool_result") answered.add(ev.custom_tool_use_id);
  }
  const pending = [...uses.values()].filter((ev) => !answered.has(ev.id));
  if (pending.length === 0) return 0;
  const results = await Promise.all(pending.map((ev) => runAssistantTool(ev.name, ev.input, user)));
  await client.beta.sessions.events.send(sessionId, {
    events: pending.map((ev, i) => ({
      type: "user.custom_tool_result",
      custom_tool_use_id: ev.id,
      content: [{ type: "text", text: results[i].text }],
      is_error: results[i].isError,
    })),
  });
  return pending.length;
}

/** A message a person can act on, for errors from the Anthropic API. */
export function friendlyError(error) {
  if (
    error?.name === "CredentialsError" ||
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  ) {
    return "The assistant's Anthropic credentials are missing or invalid. Ask an admin to check ANTHROPIC_API_KEY.";
  }
  if (error instanceof Anthropic.RateLimitError) return "The assistant is busy right now. Try again in a minute.";
  if (error instanceof Anthropic.NotFoundError) return "This conversation no longer exists. Start a new chat.";
  if (error instanceof Anthropic.APIConnectionError) return "Couldn't reach the assistant service. Check the connection and try again.";
  if (error instanceof Anthropic.APIError) return "The assistant ran into a problem. Try again.";
  return "Something went wrong. Try again.";
}
