import type { Repositories } from '../db/repositories.js';
import { maskAddress } from './email/azure.js';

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

/**
 * ADMIN_EMAILS on the server (App Service setting), applied at every start.
 * The live database only accepts connections from Azure, so this is how the
 * first admin is made there; `npm run admin:grant` remains for anywhere the
 * database is reachable. Same rule: the account must exist and have proved
 * its email. Taking an address off the list does not revoke it — use
 * `admin:grant -- email --revoke` for that.
 */
export async function applyAdminEmails(
  repos: Repositories,
  emails: readonly string[],
  log: Pick<Console, 'log'> = console
): Promise<Record<string, AdminChange>> {
  const results: Record<string, AdminChange> = {};
  for (const email of emails) {
    const result = await setAdminByEmail(repos, email, true);
    results[email] = result;
    log.log(`[admin] ${maskAddress(email)}: ${result}`);
  }
  return results;
}
