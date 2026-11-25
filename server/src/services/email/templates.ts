import type { Language } from '../../types/index.js';

/**
 * Every email the server sends, in every launch language (CLAUDE.md rule 13).
 * `tests/email.test.ts` fails if a language is missing a template or a
 * template forgets to show the code.
 *
 * Codes are never put in the subject: phones show subjects on the lock
 * screen, to anyone holding the phone.
 */

export type EmailKind =
  | 'verify_email'
  | 'reset_password'
  | 'account_exists'
  | 'verification_approved'
  | 'verification_rejected';

/** `value` is the code for code emails, the admin's reason for a rejection. */
type Template = { subject: string; text: (value: string) => string };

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
    verification_approved: {
      subject: 'Your Annapurna account is verified',
      text: () =>
        'We checked your details and your account is now verified.\n\n' +
        'You will be able to share and claim food as soon as listings open in the app.',
    },
    verification_rejected: {
      subject: 'We could not verify your Annapurna account',
      text: (reason) =>
        'We checked the details you sent and could not verify your account.\n\n' +
        `Reason: ${reason}\n\n` +
        'You can correct this and send your details again from your account page in the app.',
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
    verification_approved: {
      subject: 'आपका अन्नपूर्णा खाता सत्यापित हो गया है',
      text: () =>
        'हमने आपकी जानकारी जाँच ली है और आपका खाता अब सत्यापित है।\n\n' +
        'ऐप में खाना देने और लेने की सुविधा शुरू होते ही आप इसका इस्तेमाल कर सकेंगे।',
    },
    verification_rejected: {
      subject: 'हम आपका अन्नपूर्णा खाता सत्यापित नहीं कर पाए',
      text: (reason) =>
        'हमने आपकी भेजी जानकारी जाँची, लेकिन आपका खाता सत्यापित नहीं कर पाए।\n\n' +
        `कारण: ${reason}\n\n` +
        'आप ऐप में अपने खाते के पेज से जानकारी ठीक करके दोबारा भेज सकते हैं।',
    },
  },
};
