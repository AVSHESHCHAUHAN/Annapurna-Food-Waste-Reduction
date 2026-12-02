import { ApiError as GeminiError, FinishReason, GoogleGenAI } from '@google/genai';
import { ApiError } from '../../utils/errors.js';
import { cleanAnswer, type RecipeModel } from './index.js';
import { ANSWER_SCHEMA, SYSTEM_PROMPT, buildUserPrompt } from './prompt.js';

/**
 * The call to Google Gemini (official SDK, @google/genai). The key
 * (GEMINI_API_KEY) is read from the server's settings and used here only:
 * never sent to the app, never logged.
 *
 * - The same prompt and the same answer shape as the Claude call: JSON
 *   checked against ANSWER_SCHEMA (`responseJsonSchema`), then `cleanAnswer`.
 * - Anything but a normal finish (cut off, blocked for safety, no JSON) is
 *   one generic error, and the person's daily count is given back.
 */

const failed = () => new ApiError('We could not make recipe ideas just now. Please try again.', 502, undefined, 'recipes_failed');

/** `fetch` only for tests: they check the request we send and how answers are read, without a key. */
export function geminiRecipes(config: { apiKey: string; model: string; fetch?: typeof fetch }): RecipeModel {
  // A phone should not wait more than a minute.
  const ai = new GoogleGenAI({ apiKey: config.apiKey, httpOptions: { timeout: 60_000, ...(config.fetch ? { fetch: config.fetch } : {}) } });

  return async (ask, today) => {
    let response: Awaited<ReturnType<typeof ai.models.generateContent>>;
    try {
      response = await ai.models.generateContent({
        model: config.model,
        contents: buildUserPrompt(ask, today),
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseJsonSchema: ANSWER_SCHEMA,
          maxOutputTokens: 16000,
        },
      });
    } catch (err) {
      // Logged for us without the request (it holds the person's list); the app gets a generic answer.
      if (err instanceof GeminiError) {
        if (err.status === 429) {
          console.error('[recipes] rate limited or out of quota at Gemini');
          throw new ApiError('Recipe ideas are busy right now. Please try again in a minute.', 503, undefined, 'recipes_busy');
        }
        if (err.status === 400 || err.status === 401 || err.status === 403) {
          console.error('[recipes] Gemini refused the request: check GEMINI_API_KEY and RECIPE_MODEL', err.status);
          throw failed();
        }
        console.error('[recipes] Gemini error', err.status);
        throw failed();
      }
      console.error('[recipes] could not reach Gemini', err instanceof Error ? err.message : err);
      throw failed();
    }

    // Tokens only (no content): what each request costs, for the bill.
    const usage = response.usageMetadata;
    console.log('[recipes] tokens', config.model, usage?.promptTokenCount ?? 0, 'in', usage?.candidatesTokenCount ?? 0, 'out', usage?.thoughtsTokenCount ?? 0, 'thinking');

    if (response.promptFeedback?.blockReason) {
      console.error('[recipes] Gemini blocked the request:', response.promptFeedback.blockReason);
      throw failed();
    }
    const finish = response.candidates?.[0]?.finishReason;
    if (finish !== FinishReason.STOP) {
      console.error('[recipes] answer stopped early:', finish);
      throw failed();
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(response.text ?? '');
    } catch {
      console.error('[recipes] the answer was not JSON');
      throw failed();
    }
    return cleanAnswer(parsed, ask.serves);
  };
}
