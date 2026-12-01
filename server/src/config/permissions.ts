import type { AccountType, User } from '../types/index.js';

/**
 * Who may do what. The only place that decides it — routes ask here through
 * `requirePermission`, and the app only mirrors it to hide buttons (CLAUDE.md
 * rule 12: hiding a button is not access control).
 *
 * From docs/PLAN.md §1 and §3:
 *  - donations come from verified businesses (homes after v1) and go only
 *    to verified NGOs
 *  - sales come only from verified businesses with an FSSAI licence number
 *  - anyone signed up as a buyer, and NGOs, may buy
 *  - admin is a flag, never an account type, never chosen at sign-up
 */
export type Action = 'post_donation' | 'post_sale' | 'post_home_donation' | 'upload_food_photo' | 'claim_donation' | 'buy_sale' | 'get_food_alerts' | 'edit_business_profile' | 'get_recipes' | 'review_accounts';

export type Denial = 'not_signed_in' | 'wrong_role' | 'not_verified' | 'no_fssai' | 'not_admin';

type Rule =
  | { admin: true }
  | { admin?: false; roles: readonly AccountType[]; verified: boolean; fssai?: boolean };

export const PERMISSIONS: Record<Action, Rule> = {
  post_donation: { roles: ['business'], verified: true },
  post_sale: { roles: ['business'], verified: true, fssai: true },
  // Homes donate, never sell: sealed packaged food and dry groceries only, to verified NGOs.
  // Nothing to verify about a household beyond its confirmed email (checked for every action).
  post_home_donation: { roles: ['buyer'], verified: false },
  // Whoever may post food may upload its photos first (businesses, and households for their packs).
  upload_food_photo: { roles: ['business', 'buyer'], verified: false },
  claim_donation: { roles: ['ngo'], verified: true },
  buy_sale: { roles: ['buyer', 'ngo'], verified: false },
  // Alerts about food posted nearby: the people who take food. What each
  // alert is about is checked again when it is sent (claim_donation / buy_sale).
  get_food_alerts: { roles: ['buyer', 'ngo'], verified: false },
  // A business describes itself before (and after) it is verified: the profile is part of what admins check.
  edit_business_profile: { roles: ['business'], verified: false },
  // Recipe ideas from what is left in a kitchen: everyone with a confirmed email (each request is counted).
  get_recipes: { roles: ['buyer', 'ngo', 'business'], verified: false },
  review_accounts: { admin: true },
};

export type Subject = Pick<User, 'accountType' | 'verificationStatus' | 'emailVerified' | 'isAdmin' | 'fssaiNumber'>;

const FSSAI = /^\d{14}$/;

export function check(user: Subject | null | undefined, action: Action): { ok: true } | { ok: false; reason: Denial } {
  if (!user || !user.emailVerified) return { ok: false, reason: 'not_signed_in' };

  const rule = PERMISSIONS[action];
  if (rule.admin) return user.isAdmin === true ? { ok: true } : { ok: false, reason: 'not_admin' };

  if (!rule.roles.includes(user.accountType)) return { ok: false, reason: 'wrong_role' };
  if (rule.verified && user.verificationStatus !== 'verified') return { ok: false, reason: 'not_verified' };
  if (rule.fssai && !FSSAI.test(user.fssaiNumber ?? '')) return { ok: false, reason: 'no_fssai' };
  return { ok: true };
}

export function can(user: Subject | null | undefined, action: Action): boolean {
  return check(user, action).ok;
}
