import type { Repositories } from '../db/repositories.js';

export type AdminChange = 'granted' | 'revoked' | 'unchanged' | 'not_found' | 'unverified';

/**
 * Makes an existing account an admin, or stops it being one. The only way
 * an admin comes to exist: there is no route for it and sign-up ignores the
 * field. Run from a developer machine: `npm run admin:grant -- someone@x.in`.
 *
 * Only an account whose email is verified can become an admin — the person
 * has proved they own the address the admin rights are attached to.
 */
export async function setAdminByEmail(repos: Repositories, email: string, isAdmin: boolean): Promise<AdminChange> {
  const user = await repos.users.findByEmail(email);
  if (!user) return 'not_found';
  if (isAdmin && !user.emailVerified) return 'unverified';
  if ((user.isAdmin === true) === isAdmin) return 'unchanged';

  const updated = await repos.users.setAdmin(user.id, isAdmin);
  if (!updated) return 'not_found';
  return isAdmin ? 'granted' : 'revoked';
}
