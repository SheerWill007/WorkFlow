import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import prisma from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { assistantClient } from "@/lib/assistant/client";
import { friendlyError } from "@/lib/assistant/session";

async function own(userId, id) {
  return prisma.assistantConversation.findFirst({ where: { id, userId } });
}

/** GET /api/assistant/[id]: the conversation's messages (questions and answers only). */
export async function GET(req, { params }) {
  const { user, response } = await authorize();
  if (response) return response;
  const { id } = await params;
  const conversation = await own(user.id, id);
  if (!conversation) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });

  try {
    const messages = [];
    for await (const ev of assistantClient().beta.sessions.events.list(conversation.sessionId, {
      types: ["user.message", "agent.message"],
      order: "asc",
    })) {
      const text = (ev.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("");
      if (!text) continue;
      const role = ev.type === "user.message" ? "user" : "assistant";
      const last = messages[messages.length - 1];
      // Several agent messages in one turn read as one answer.
      if (role === "assistant" && last?.role === "assistant") last.text += `\n\n${text}`;
      else messages.push({ id: ev.id, role, text });
    }
    return NextResponse.json({ id: conversation.id, title: conversation.title, messages });
  } catch (error) {
    console.error("[assistant] could not load conversation:", error);
    return NextResponse.json({ error: friendlyError(error) }, { status: 502 });
  }
}

/** DELETE /api/assistant/[id]: delete the conversation here and its history at Anthropic. */
export async function DELETE(req, { params }) {
  const { user, response } = await authorize();
  if (response) return response;
  const { id } = await params;
  const conversation = await own(user.id, id);
  if (!conversation) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });

  try {
    await assistantClient().beta.sessions.delete(conversation.sessionId);
  } catch (error) {
    if (!(error instanceof Anthropic.NotFoundError)) {
      console.error("[assistant] could not delete session:", error);
      return NextResponse.json({ error: "Couldn't delete the conversation. Try again in a moment." }, { status: 502 });
    }
  }
  await prisma.assistantConversation.delete({ where: { id } });
  return NextResponse.json({ message: "Conversation deleted" });
}
