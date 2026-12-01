import Anthropic from '@anthropic-ai/sdk';
import { ApiError } from '../../utils/errors.js';
import { cleanAnswer, type RecipeModel } from './index.js';
import { ANSWER_SCHEMA, SYSTEM_PROMPT, buildUserPrompt } from './prompt.js';

/**
 * The call to Claude. The key (ANTHROPIC_API_KEY) is read from the server's
 * settings and used here only: never sent to the app, never logged.
 *
 * - Structured outputs (`output_config.format`): the answer is JSON of one
 *   fixed shape, checked again by `cleanAnswer`.
 * - Effort `low`: recipe ideas are not hard reasoning, and output tokens are
 *   most of the cost.
 * - Server-side fallback on a refusal, on the models that offer it.
 */

/** Models that take `fallbacks: "default"` (the rest simply stop on a refusal). */
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5', 'claude-fable-5-2', 'claude-fable-5-1']);

const failed = () => new ApiError('We could not make recipe ideas just now. Please try again.', 502, undefined, 'recipes_failed');

/** `fetch` only for tests: they check the request we send and how answers are read, without a key. */
export function claudeRecipes(config: { apiKey: string; model: string; fetch?: typeof fetch }): RecipeModel {
  // One retry, and a phone should not wait more than a minute.
  const client = new Anthropic({ apiKey: config.apiKey, maxRetries: 1, timeout: 60_000, ...(config.fetch ? { fetch: config.fetch } : {}) });
  const fallback = FALLBACK_MODELS.has(config.model);

  return async (ask, today) => {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await client.beta.messages.create({
        model: config.model,
        max_tokens: 16000,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: buildUserPrompt(ask, today) }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: ANSWER_SCHEMA } },
        ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      });
    } catch (err) {
      // Logged for us without the request (it holds the person's list); the app gets a generic answer.
      if (err instanceof Anthropic.RateLimitError) {
        console.error('[recipes] rate limited by the model provider');
        throw new ApiError('Recipe ideas are busy right now. Please try again in a minute.', 503, undefined, 'recipes_busy');
      }
      if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
        console.error('[recipes] the API key was refused: check ANTHROPIC_API_KEY and the account balance');
        throw failed();
      }
      if (err instanceof Anthropic.APIError) {
        console.error('[recipes] model error', err.status, err.message);
        throw failed();
      }
      console.error('[recipes] could not reach the model', err instanceof Error ? err.message : err);
      throw failed();
    }

    // Tokens only (no content): what each request costs, for the bill.
    console.log('[recipes] tokens', response.model, response.usage.input_tokens, 'in', response.usage.output_tokens, 'out');

    if (response.stop_reason !== 'end_turn') {
      console.error('[recipes] answer stopped early:', response.stop_reason);
      throw failed();
    }
    const block = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text');
    let parsed: unknown;
    try {
      parsed = JSON.parse(block?.text ?? '');
    } catch {
      console.error('[recipes] the answer was not JSON');
      throw failed();
    }
    return cleanAnswer(parsed, ask.serves);
  };
}
