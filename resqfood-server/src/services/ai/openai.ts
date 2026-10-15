import { env } from '../../config/env.js';
import { ApiError } from '../../utils/errors.js';
import { MAX_OUTPUT_TOKENS, SYSTEM_PROMPT, buildUserPrompt } from './prompt.js';

/**
 * The call to the model provider.
 *
 * THE API KEY LIVES IN THE BACKEND'S .env AS `AI_API_KEY`, and is read here
 * and nowhere else. It is never sent to the app, never logged, and never
 * committed. The app calls our `/v1/ai/ask`; we call OpenAI. That one hop is
 * the entire reason this file exists — an app with the key inside it is an
 * app anyone can unzip and spend your credit with.
 *
 * Written against the HTTP API rather than the SDK: one endpoint, one shape,
 * and no dependency that needs updating every time the SDK has a major
 * version.
 */

const OPENAI_BASE_URL = 'https://api.openai.com/v1';

/**
 * Any OpenAI-compatible provider works by setting AI_BASE_URL — for example
 * Gemini's compatibility endpoint, which has a free tier. Read per call so a
 * test can point it at a fake server.
 */
function chatCompletionsUrl(): string {
  const base = (process.env.AI_BASE_URL?.trim() || OPENAI_BASE_URL).replace(/\/+$/, '');
  return `${base}/chat/completions`;
}

/** Cheap and fast enough for short kitchen answers. Override with AI_MODEL. */
const DEFAULT_MODEL = 'gpt-4o-mini';

const TIMEOUT_MS = 25_000;

export type InventoryLine = { name: string; category: string; expiryDate: string };

type OpenAiResponse = {
  choices?: { message?: { content?: string } }[];
  error?: { message?: string; type?: string };
};

export async function askModel(
  question: string,
  inventory: InventoryLine[]
): Promise<string> {
  if (!env.aiApiKey) {
    throw new ApiError(
      'The assistant is not configured on this server yet.',
      503
    );
  }

  let payload: OpenAiResponse;
  try {
    const response = await fetch(chatCompletionsUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.aiApiKey}`,
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL?.trim() || DEFAULT_MODEL,
        max_tokens: MAX_OUTPUT_TOKENS,
        // Low but not zero: the same question twice should not give a
        // word-for-word identical answer, but this is not a creative task.
        temperature: 0.4,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildUserPrompt(question, inventory) },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    payload = (await response.json()) as OpenAiResponse;

    if (!response.ok) {
      // Logged in full for us; never passed to the client, because provider
      // errors quote request bodies and sometimes key prefixes.
      console.error('[ai] provider error', response.status, payload.error);

      if (response.status === 429) {
        throw new ApiError('The assistant is busy right now. Try again in a moment.', 429);
      }
      if (response.status === 401 || response.status === 403) {
        // A billing or key problem is ours, not the user's — do not tell
        // them to check anything.
        throw new ApiError('The assistant is unavailable right now.', 503);
      }
      throw new ApiError('The assistant could not answer that. Please try again.', 502);
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error('[ai] request failed', err);
    throw new ApiError('Could not reach the assistant. Please try again.', 503);
  }

  const text = payload.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new ApiError('The assistant could not answer that. Please try again.', 502);
  }

  return text;
}
