import Anthropic from "@anthropic-ai/sdk";
import { ANTHROPIC_API_KEY, ANTHROPIC_BASE_URL, LIMITS, PAGE_AI_MODEL } from "./config.ts";
import { one } from "./platform.ts";
import { decrypt, limit, Oops } from "./util.ts";

/** A person's own key wins; otherwise the service's, if it has one. */
export async function clientFor(userId: string): Promise<{ client: Anthropic; own: boolean } | null> {
  const row = await one<{ ai_key: string | null }>("select ai_key from users where id = ?", [userId]);
  const key = row?.ai_key ? decrypt(row.ai_key) : ANTHROPIC_API_KEY;
  return key ? { client: new Anthropic({ apiKey: key, baseURL: ANTHROPIC_BASE_URL }), own: !!row?.ai_key } : null;
}

export interface AskInput { prompt: string | { role: "user" | "assistant"; content: string }[]; system?: string; schema?: Record<string, unknown>; images?: { type: string; data: string }[] }

/** A page asking the model, paid for by the page's owner and rationed per viewer. */
export async function ask(ownerId: string, viewerId: string, pageId: string, input: AskInput, onText: (t: string) => void, signal?: AbortSignal) {
  const ai = await clientFor(ownerId);
  if (!ai) throw new Oops(503, "no_ai", "This page's owner hasn't connected a model.");
  limit(`ai:${pageId}:${viewerId}`, LIMITS.aiCallsPerViewerHour / 60, LIMITS.aiCallsPerViewerHour);
  limit(`ai:${pageId}`, 60, 120);
  const turns: Anthropic.Beta.BetaMessageParam[] = typeof input.prompt === "string" ? [{ role: "user", content: input.prompt }] : input.prompt.slice(-40).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content) }));
  if (!turns.length || turns.at(-1)!.role !== "user") throw new Oops(400, "bad_prompt", "The last message must come from the user.");
  if (JSON.stringify(turns).length > 400_000) throw new Oops(413, "too_big", "That prompt is too long.");
  if (input.images?.length) {
    const last = turns.at(-1)!;
    last.content = [...input.images.slice(0, 5).map((i) => ({ type: "image" as const, source: { type: "base64" as const, media_type: i.type as "image/png", data: i.data } })), { type: "text" as const, text: String(last.content) }];
  }
  const stream = ai.client.beta.messages.stream(
    {
      model: PAGE_AI_MODEL,
      max_tokens: 16000,
      system: `${input.system ?? ""}\n\nYou are answering from inside a web page. Reply with the answer only, in plain text unless asked for another format.`.trim(),
      messages: turns,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", ...(input.schema ? { format: { type: "json_schema" as const, schema: input.schema } } : {}) },
    },
    { signal },
  );
  stream.on("text", (t) => onText(t));
  try {
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new Oops(422, "refused", "The model declined to answer that.");
    const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    if (input.schema) {
      try { return { text, value: JSON.parse(text) }; } catch { throw new Oops(502, "bad_json", "The model's answer didn't match the format. Try again."); }
    }
    return { text, truncated: msg.stop_reason === "max_tokens" };
  } catch (e) {
    throw friendly(e);
  }
}

export function friendly(e: unknown): Error {
  if (e instanceof Oops) return e;
  if (e instanceof Anthropic.APIUserAbortError) return new Oops(400, "stopped", "Stopped.");
  if (e instanceof Anthropic.AuthenticationError) return new Oops(502, "bad_key", "Anthropic rejected the API key. Check it in Settings.");
  if (e instanceof Anthropic.RateLimitError) return new Oops(429, "rate_limited", "The model is busy. Try again in a minute.");
  if (e instanceof Anthropic.APIConnectionError) return new Oops(502, "unreachable", "Couldn't reach the model. Try again.");
  if (e instanceof Anthropic.APIError) return new Oops(502, "model_error", `The model returned an error: ${e.message.slice(0, 200)}`);
  return e as Error;
}
