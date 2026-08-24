import Anthropic from "@anthropic-ai/sdk";

// Claude Sonnet (latest 4.x generation available on the API today).
// If ANTHROPIC_API_KEY is missing OR the call fails for any reason, callers
// MUST fall back to the local deterministic engine — the app must never crash.
export const CLAUDE_MODEL = "claude-sonnet-4-5-20250929";

let client: Anthropic | null | undefined;

function getClient(): Anthropic | null {
  if (client !== undefined) return client;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    client = null;
    return client;
  }
  try {
    client = new Anthropic({ apiKey });
  } catch {
    client = null;
  }
  return client;
}

export function hasClaude(): boolean {
  return getClient() !== null;
}

/**
 * Ask Claude for a plain-text narrative. Returns null on any failure
 * (missing key, network error, rate limit, etc.) so the caller can use a
 * deterministic local fallback instead of crashing the request.
 */
export async function askClaude(params: {
  system: string;
  prompt: string;
  maxTokens?: number;
}): Promise<string | null> {
  const anthropic = getClient();
  if (!anthropic) return null;

  try {
    const response = await anthropic.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: params.maxTokens ?? 700,
      system: params.system,
      messages: [{ role: "user", content: params.prompt }],
    });

    const block = response.content.find((c) => c.type === "text");
    if (block && block.type === "text") {
      return block.text.trim();
    }
    return null;
  } catch (error) {
    console.error("[claude] request failed, falling back to local engine:", error);
    return null;
  }
}
