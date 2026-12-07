import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { assistantClient, assistantConfig, isAssistantConfigured } from "@/lib/assistant/client";
import { TOOL_LABELS, runAssistantTool } from "@/lib/assistant/tools";
import { contextMessage, friendlyError, settlePendingToolCalls, todayInAppTz } from "@/lib/assistant/session";

export const runtime = "nodejs";
// A turn can include several tool lookups; give it room.
export const maxDuration = 300;

// Hard spend cap per conversation, in US cents (Managed Agents session budget).
const BUDGET_CENTS = String(parseInt(process.env.ASSISTANT_BUDGET_CENTS ?? "200", 10) || 200);

/** GET /api/assistant: the signed-in person's conversations, newest first. */
export async function GET() {
  const { user, response } = await authorize();
  if (response) return response;
  const conversations = await prisma.assistantConversation.findMany({
    where: { userId: user.id },
    select: { id: true, title: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ configured: isAssistantConfigured(), conversations });
}

/**
 * POST /api/assistant  { message, conversationId? }
 * Streams the reply as server-sent events:
 *   { type: "conversation", id, title }  a new conversation was started
 *   { type: "text", delta }              more of the answer
 *   { type: "break" }                    the assistant finished one message (more may follow)
 *   { type: "tool", name, label }        it's looking something up
 *   { type: "error", message }           something went wrong
 *   { type: "done" }
 */
export async function POST(req) {
  const { user, response } = await authorize();
  if (response) return response;

  if (!isAssistantConfigured()) {
    return NextResponse.json(
      { error: "The assistant isn't set up yet. An admin needs to run `npm run assistant:setup`." },
      { status: 503 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const message = String(body.message ?? "").trim();
  if (!message) return NextResponse.json({ error: "Type a question first" }, { status: 400 });
  if (message.length > 4000) return NextResponse.json({ error: "That message is too long (4,000 characters max)" }, { status: 400 });

  let conversation = null;
  if (body.conversationId) {
    conversation = await prisma.assistantConversation.findFirst({ where: { id: body.conversationId, userId: user.id } });
    if (!conversation) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  const client = assistantClient();
  const { agentId, environmentId } = assistantConfig();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      try {
        if (!conversation) {
          const session = await client.beta.sessions.create({
            agent: agentId,
            environment_id: environmentId,
            title: `OneFlow · ${user.name || user.email}`,
            metadata: { user_id: user.id },
            budget: { type: "limit", max_list_cost: { amount: BUDGET_CENTS, currency: "USD" } },
          });
          conversation = await prisma.assistantConversation.create({
            data: { userId: user.id, sessionId: session.id, title: message.replace(/\s+/g, " ").slice(0, 80) },
          });
          send({ type: "conversation", id: conversation.id, title: conversation.title });
        }

        const sessionId = conversation.sessionId;
        const today = todayInAppTz();
        const events = [];
        if (conversation.contextDate !== today) {
          events.push({ type: "system.message", content: [{ type: "text", text: contextMessage(user, today) }] });
        }
        events.push({ type: "user.message", content: [{ type: "text", text: message }] });

        // Open the stream first so nothing the agent does is missed, then send.
        const events$ = await client.beta.sessions.events.stream(sessionId, { event_deltas: ["agent.message"] });
        try {
          await client.beta.sessions.events.send(sessionId, { events });
        } catch (error) {
          // A tool call from an interrupted earlier answer is still open: answer it, then retry.
          if (error instanceof Anthropic.BadRequestError && (await settlePendingToolCalls(sessionId, user)) > 0) {
            await client.beta.sessions.events.send(sessionId, { events });
          } else {
            throw error;
          }
        }
        await prisma.assistantConversation.update({ where: { id: conversation.id }, data: { contextDate: today } });

        const shown = new Map(); // agent.message id -> text already sent from previews
        // If an older, interrupted turn finishes first, keep listening until this message is answered.
        let ourMessageSeen = false;
        for await (const ev of events$) {
          if (ev.type === "user.message") {
            ourMessageSeen = true;
          } else if (ev.type === "event_delta") {
            const text = ev.delta?.content?.text;
            if (text) {
              shown.set(ev.event_id, (shown.get(ev.event_id) ?? "") + text);
              send({ type: "text", delta: text });
            }
          } else if (ev.type === "agent.message") {
            // The buffered message is the authoritative text; send whatever the previews missed.
            const full = ev.content.filter((b) => b.type === "text").map((b) => b.text).join("");
            const already = shown.get(ev.id) ?? "";
            const rest = full.startsWith(already) ? full.slice(already.length) : full;
            if (rest) send({ type: "text", delta: rest });
            shown.delete(ev.id);
            send({ type: "break" });
          } else if (ev.type === "agent.custom_tool_use") {
            send({ type: "tool", name: ev.name, label: TOOL_LABELS[ev.name] ?? "Looking that up" });
            const result = await runAssistantTool(ev.name, ev.input, user);
            await client.beta.sessions.events.send(sessionId, {
              events: [
                {
                  type: "user.custom_tool_result",
                  custom_tool_use_id: ev.id,
                  content: [{ type: "text", text: result.text }],
                  is_error: result.isError,
                },
              ],
            });
          } else if (ev.type === "session.status_idle") {
            const reason = ev.stop_reason?.type;
            if (reason === "requires_action") continue; // waiting on a tool result we're sending
            if (reason === "end_turn" && !ourMessageSeen) continue; // that was the older turn
            if (reason === "budget_reached") {
              send({ type: "error", message: "This conversation reached its spending limit. Start a new chat to keep going." });
            } else if (reason === "refusal") {
              send({ type: "error", message: "The assistant can't help with that request." });
            } else if (reason === "retries_exhausted") {
              send({ type: "error", message: "The assistant couldn't finish after several tries. Please try again." });
            }
            break;
          } else if (ev.type === "session.status_terminated") {
            send({ type: "error", message: "This conversation has ended. Start a new chat." });
            break;
          } else if (ev.type === "session.error") {
            console.warn("[assistant] session error:", ev.error?.type, ev.error?.message);
          }
        }
        await prisma.assistantConversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });
        send({ type: "done" });
      } catch (error) {
        console.error("[assistant] turn failed:", error);
        send({ type: "error", message: friendlyError(error) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
