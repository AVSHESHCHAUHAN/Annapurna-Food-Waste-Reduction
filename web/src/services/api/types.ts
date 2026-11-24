/** The server's shapes (server/src/types/index.ts), as the app uses them. */
export type AccountType = 'buyer' | 'business' | 'ngo';
export type Language = 'en' | 'hi';
/** How an NGO proved itself. Without a Darpan ID: 2 free donations, then a fee. */
export type RegistrationKind = 'darpan' | 'trust' | 'society' | 'section8';

export type DocumentType = 'application/pdf' | 'image/jpeg' | 'image/png';

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export type User = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  accountType: AccountType;
  businessName?: string;
  verificationStatus: VerificationStatus;
  /** 14 digits, for a business. */
  fssaiNumber?: string;
  /** NGO Darpan ID, or (no Darpan ID) the trust/society/Section 8 number. */
  registrationId?: string;
  registrationKind?: RegistrationKind;
  /** Why an application was rejected. */
  verificationNote?: string;
  verificationDocType?: DocumentType;
  verificationSubmittedAt?: string;
  emailVerified: boolean;
  language: Language;
  isAdmin?: boolean;
  createdAt: string;
};

/** A signed-in session. `token` lasts 15 minutes; the long-lived refresh
 *  token is an httpOnly cookie that no script, ours included, can read. */
export type AuthSession = { token: string; tokenExpiresAt: string; user: User };

export type SignUpInput = {
  name: string;
  email: string;
  password: string;
  phone?: string;
  accountType: AccountType;
  businessName?: string;
  language: Language;
};

/**
 * What went wrong, as a code the screen translates. The server's own
 * messages are English only, so they are never shown.
 */
export type AuthErrorCode =
  | 'network' // no connection, or the server is unreachable
  | 'tooMany' // rate limit: wait and try again
  | 'wrongPassword'
  | 'emailUnverified' // right password, email not confirmed: a code was sent
  | 'codeInvalid'
  | 'invalid' // the server rejected a field
  | 'signedOut' // no valid session
  | 'server'; // anything else: our fault, not theirs

export class AuthError extends Error {
  constructor(
    readonly code: AuthErrorCode,
    readonly field?: string,
    /** The server's own code (e.g. "fssai_invalid"), for screens that say more. */
    readonly serverCode?: string
  ) {
    super(code);
    this.name = 'AuthError';
  }
}
