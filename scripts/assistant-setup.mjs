/**
 * One-time setup for the AI assistant on Claude Managed Agents.
 *
 *   npm run assistant:setup
 *
 * Creates the assistant's environment and agent from lib/assistant/definition.mjs,
 * or updates the agent in place when that file changed (a new agent version; open
 * conversations keep the version they started with). The IDs are saved to .env as
 * ASSISTANT_AGENT_ID and ASSISTANT_ENVIRONMENT_ID; copy them to Vercel too.
 *
 * Credentials: run `ant auth login` once, or set ANTHROPIC_API_KEY.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { agentBody } from "../lib/assistant/definition.mjs";

const ENV_FILE = ".env";

function saveEnv(values) {
  let text = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : "";
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}="${value}"`;
    const pattern = new RegExp(`^${key}=.*$`, "m");
    text = pattern.test(text) ? text.replace(pattern, line) : `${text.replace(/\s*$/, "")}\n${line}\n`;
  }
  writeFileSync(ENV_FILE, text);
}

/** Only the fields we manage, in a stable shape, to tell whether an update is needed. */
function comparable(agent) {
  return JSON.stringify({
    name: agent.name,
    model: typeof agent.model === "string" ? agent.model : agent.model?.id,
    effort: typeof agent.model === "object" ? (agent.model.effort?.type ?? agent.model.effort) : undefined,
    system: agent.system,
    tools: (agent.tools ?? []).map((t) => ({ name: t.name, description: t.description, input_schema: t.input_schema })),
  });
}

async function main() {
  const client = new Anthropic();
  const desired = agentBody();

  let environmentId = process.env.ASSISTANT_ENVIRONMENT_ID;
  if (environmentId) {
    await client.beta.environments.retrieve(environmentId);
    console.log(`Environment ${environmentId} already exists.`);
  } else {
    // The assistant only uses OneFlow's own tools, so its container needs no network access.
    const env = await client.beta.environments.create({
      name: "oneflow-assistant",
      config: { type: "cloud", networking: { type: "limited" } },
    });
    environmentId = env.id;
    console.log(`Created environment ${environmentId}.`);
  }

  let agentId = process.env.ASSISTANT_AGENT_ID;
  if (agentId) {
    const current = await client.beta.agents.retrieve(agentId);
    if (comparable(current) === comparable({ ...desired, model: desired.model })) {
      console.log(`Agent ${agentId} is up to date (version ${current.version}).`);
    } else {
      const updated = await client.beta.agents.update(agentId, { ...desired, version: current.version });
      console.log(`Updated agent ${agentId} to version ${updated.version}.`);
    }
  } else {
    const agent = await client.beta.agents.create(desired);
    agentId = agent.id;
    console.log(`Created agent ${agentId} (version ${agent.version}).`);
  }

  saveEnv({ ASSISTANT_AGENT_ID: agentId, ASSISTANT_ENVIRONMENT_ID: environmentId });
  console.log("\nSaved to .env. For production, add these to your Vercel environment variables:");
  console.log(`  ASSISTANT_AGENT_ID=${agentId}`);
  console.log(`  ASSISTANT_ENVIRONMENT_ID=${environmentId}`);
}

main().catch((err) => {
  if (err?.status === 401) {
    console.error("Anthropic rejected the credentials. Run `ant auth login`, or set ANTHROPIC_API_KEY in .env.");
  } else {
    console.error(err?.message ?? err);
  }
  process.exitCode = 1;
});
