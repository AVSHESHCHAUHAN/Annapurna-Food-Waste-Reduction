import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_COMMENT, MAX_NOTE, REFUSAL_REASONS, SAFETY_REASONS } from '../src/lib/quality';

const server = readFileSync(new URL('../../server/src/config/quality.ts', import.meta.url), 'utf8');
const strings = (text: string | undefined) => [...(text ?? '').matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);

describe('quality rules match the server', () => {
  it('REFUSAL_REASONS', () => expect(strings(server.match(/REFUSAL_REASONS = \[([^\]]*)\]/)?.[1])).toEqual([...REFUSAL_REASONS]));
  it('SAFETY_REASONS', () => expect(strings(server.match(/SAFETY_REASONS[^=]*= \[([^\]]*)\]/)?.[1])).toEqual([...SAFETY_REASONS]));
  it('limits', () => {
    expect(Number(server.match(/MAX_NOTE = (\d+)/)?.[1])).toBe(MAX_NOTE);
    expect(Number(server.match(/MAX_COMMENT = (\d+)/)?.[1])).toBe(MAX_COMMENT);
  });
});
