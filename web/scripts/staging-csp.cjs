/**
 * Staging build only: the Content-Security-Policy in staticwebapp.config.json
 * names the production server; staging talks to its own. Replaces exactly
 * that address and fails loudly if it is not found, so the CSP can never be
 * left pointing at the wrong server (or at both).
 *
 *   node scripts/staging-csp.cjs dist/staticwebapp.config.json
 */
const fs = require('fs');
const file = process.argv[2];
const PROD = 'https://api.annapurna.my.id';
const STAGING = 'https://api-staging.annapurna.my.id';

const config = JSON.parse(fs.readFileSync(file, 'utf8'));
const csp = config.globalHeaders['content-security-policy'];
const count = csp.split(PROD).length - 1;
if (count < 2) throw new Error(`Expected the production server in connect-src and img-src, found it ${count} time(s).`);
config.globalHeaders['content-security-policy'] = csp.split(PROD).join(STAGING);
fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
console.log(`CSP now names ${STAGING} (${count} places).`);
