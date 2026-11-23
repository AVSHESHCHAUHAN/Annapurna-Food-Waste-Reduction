import type { Language } from '../../types/index.js';

/**
 * Every email the server sends, in every launch language (CLAUDE.md rule 13).
 * `tests/email.test.ts` fails if a language is missing a template or a
 * template forgets to show the code.
 *
 * Codes are never put in the subject: phones show subjects on the lock
 * screen, to anyone holding the phone.
 */

export type EmailKind = 'verify_email' | 'reset_password' | 'account_exists';

type Template = { subject: string; text: (code: string) => string };

export const TEMPLATES: Record<Language, Record<EmailKind, Template>> = {
  en: {
    verify_email: {
      subject: 'Your Annapurna verification code',
      text: (code) =>
        `Your Annapurna code is ${code}\n\n` +
        'Enter it in the app to finish signing up. It expires in 10 minutes.\n\n' +
        'If you did not sign up for Annapurna, you can ignore this email.',
    },
    reset_password: {
      subject: 'Your Annapurna password reset code',
      text: (code) =>
        `Your code to set a new password is ${code}\n\n` +
        'It expires in 10 minutes. Setting a new password signs you out on every device.\n\n' +
        'If you did not ask for this, you can ignore this email. Your password stays the same.',
    },
    account_exists: {
      subject: 'You already have an Annapurna account',
      text: () =>
        'Someone, hopefully you, tried to sign up with this email address.\n\n' +
        'You already have an account. Log in, or use "Forgot password" in the app to set a new password.\n\n' +
        'If this was not you, you can ignore this email. Nothing has changed.',
    },
  },
  hi: {
    verify_email: {
      subject: 'आपका अन्नपूर्णा सत्यापन कोड',
      text: (code) =>
        `आपका अन्नपूर्णा कोड ${code} है\n\n` +
        'साइन-अप पूरा करने के लिए इसे ऐप में डालें। यह 10 मिनट में समाप्त हो जाएगा।\n\n' +
        'अगर आपने अन्नपूर्णा पर साइन-अप नहीं किया है, तो इस ईमेल को अनदेखा करें।',
    },
    reset_password: {
      subject: 'आपका अन्नपूर्णा पासवर्ड बदलने का कोड',
      text: (code) =>
        `नया पासवर्ड सेट करने का आपका कोड ${code} है\n\n` +
        'यह 10 मिनट में समाप्त हो जाएगा। नया पासवर्ड सेट करने पर आप हर डिवाइस से साइन-आउट हो जाएँगे।\n\n' +
        'अगर आपने यह नहीं माँगा था, तो इस ईमेल को अनदेखा करें। आपका पासवर्ड नहीं बदलेगा।',
    },
    account_exists: {
      subject: 'आपका अन्नपूर्णा खाता पहले से है',
      text: () =>
        'किसी ने, शायद आपने, इस ईमेल पते से साइन-अप करने की कोशिश की।\n\n' +
        'आपका खाता पहले से मौजूद है। लॉग इन करें, या नया पासवर्ड सेट करने के लिए ऐप में "पासवर्ड भूल गए" चुनें।\n\n' +
        'अगर यह आप नहीं थे, तो इस ईमेल को अनदेखा करें। कुछ नहीं बदला है।',
    },
  },
};
