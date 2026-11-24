import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, type EmailKind } from '../src/services/email/templates.js';
import { composeEmail } from '../src/services/email/index.js';

/**
 * Every email exists in every launch language (CLAUDE.md rule 13), shows the
 * code when it carries one, and never puts the code in the subject (phones
 * show subjects on the lock screen).
 */
const LANGUAGES = Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[];
const KINDS = Object.keys(TEMPLATES.en) as EmailKind[];
// Emails that carry a value: the code, or for a rejection the admin's reason.
const WITH_CODE: EmailKind[] = ['verify_email', 'reset_password', 'verification_rejected'];

describe('email templates', () => {
  test('English and Hindi are both offered', () => {
    assert.deepEqual([...LANGUAGES].sort(), ['en', 'hi']);
  });

  for (const language of LANGUAGES) {
    test(`${language} has every kind of email`, () => {
      assert.deepEqual(Object.keys(TEMPLATES[language]).sort(), [...KINDS].sort());
    });

    for (const kind of KINDS) {
      test(`${language} ${kind}: shows the code in the body when it has one, never in the subject`, () => {
        const message = composeEmail(kind, 'Someone@Example.com', language, '482913');
        assert.equal(message.to, 'someone@example.com');
        assert.ok(message.subject.trim().length > 0);
        assert.doesNotMatch(message.subject, /482913/);
        if (WITH_CODE.includes(kind)) assert.match(message.text, /482913/);
        else assert.doesNotMatch(message.text, /482913/);
      });
    }
  }

  test('Hindi emails are actually in Hindi', () => {
    for (const kind of KINDS) {
      assert.match(TEMPLATES.hi[kind].subject, /[ऀ-ॿ]/, `${kind} subject is not in Devanagari`);
    }
  });
});
