import Anthropic from "@anthropic-ai/sdk";

let client;

/**
 * Anthropic client. With no arguments it finds credentials on its own:
 * ANTHROPIC_API_KEY (production), or an `ant auth login` profile (local development).
 */
export function assistantClient() {
  if (!client) client = new Anthropic();
  return client;
}

/** IDs written by `npm run assistant:setup`. */
export function assistantConfig() {
  return {
    agentId: process.env.ASSISTANT_AGENT_ID,
    environmentId: process.env.ASSISTANT_ENVIRONMENT_ID,
  };
}

export function isAssistantConfigured() {
  const { agentId, environmentId } = assistantConfig();
  return Boolean(agentId && environmentId);
}
