import type { ModelSettings } from "../types/task";

/**
 * Model provider layer.
 *
 * One contract for every model: OpenAI-compatible HTTP.
 * - Local:  Ollama  http://localhost:11434/v1
 *           LM Studio http://localhost:1234/v1
 * - Cloud:  any provider exposing /chat/completions
 * The agent never talks to a vendor SDK directly, only to this file.
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

async function postChat(
  settings: ModelSettings,
  model: string,
  messages: unknown[],
  opts: { json?: boolean; signal?: AbortSignal } = {},
): Promise<string> {
  const url = `${settings.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const res = await fetch(url, {
    method: "POST",
    signal: opts.signal,
    headers: {
      "Content-Type": "application/json",
      ...(settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model,
      messages,
      ...(opts.json ? { response_format: { type: "json_object" } } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Model request failed: ${res.status} ${await res.text()}`);
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Model returned no message content");
  return content;
}

export async function chatComplete(
  settings: ModelSettings,
  messages: ChatMessage[],
  opts: { json?: boolean; signal?: AbortSignal } = {},
): Promise<string> {
  return postChat(settings, settings.chatModel, messages, opts);
}

/** Vision call for dropped images. Uses the vision model if set, else the chat model. */
export async function visionComplete(
  settings: ModelSettings,
  dataUrl: string,
  prompt: string,
  opts: { signal?: AbortSignal } = {},
): Promise<string> {
  const model = settings.visionModel || settings.chatModel;
  if (!model) throw new Error("未配置视觉模型");
  return postChat(
    settings,
    model,
    [{
      role: "user",
      content: [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: dataUrl } },
      ],
    }],
    { signal: opts.signal },
  );
}

/** Settings-page "test connection" button. Returns the model list size. */
export async function testConnection(settings: ModelSettings): Promise<number> {
  const url = `${settings.baseUrl.replace(/\/$/, "")}/models`;
  const res = await fetch(url, {
    headers: settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {},
  });
  if (!res.ok) throw new Error(`Connection failed: ${res.status}`);
  const data = await res.json();
  return Array.isArray(data?.data) ? data.data.length : 0;
}
