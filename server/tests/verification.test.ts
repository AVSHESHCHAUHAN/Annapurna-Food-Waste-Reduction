import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { startOfIndianDay } from '../src/routes/admin.js';
import { lastSevenIndianDays } from '../src/services/adminStats.js';
import { createMemoryRepositories } from '../src/db/memory/index.js';
import { MemoryDocumentStore, sniffDocumentType } from '../src/services/documents/index.js';
import { MemoryMailer } from '../src/services/email/index.js';
import { startSession } from '../src/services/sessions.js';
import type { AccountType, StoredUser } from '../src/types/index.js';
import { defaultVerificationStatus } from '../src/utils/accounts.js';

/**
 * Step 1.5: businesses and NGOs send a number and a document; an admin
 * approves or rejects. Every state change is one guarded update.
 */

const PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.7\nfake licence\n').toString('base64')}`;
const PNG = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString('base64')}`;
const EXE = `data:application/pdf;base64,${Buffer.from('MZ\x90\x00 not really a pdf').toString('base64')}`;
const FSSAI = '12345678901234';
const DARPAN = 'DL/2017/0123456';

async function setup() {
  const repos = createMemoryRepositories();
  const mailer = new MemoryMailer();
  const documents = new MemoryDocumentStore();
  const now = () => new Date();
  const app = createApp(repos, { mailer, documents, authRateLimit: 10_000, emailRateLimit: 10_000 });

  async function account(email: string, accountType: AccountType, extra: Partial<StoredUser> = {}) {
    const user = await repos.users.create({
      name: email.split('@')[0] ?? email,
      email,
      passwordHash: 'x',
      accountType,
      businessName: accountType === 'business' ? 'Sharma Dhaba' : undefined,
      verificationStatus: defaultVerificationStatus(accountType),
      emailVerified: true,
      language: 'en',
      tokenVersion: 0,
      pushTokens: [],
      ...extra,
    });
    const { body } = await startSession({ repos, now }, user, 'test');
    return { id: user.id, auth: `Bearer ${body.token}` };
  }

  async function upload(auth: string, document = PDF) {
    return request(app).post('/v1/verification/document').set('authorization', auth).send({ document });
  }

  async function submit(auth: string, body: Record<string, string>) {
    return request(app).post('/v1/verification').set('authorization', auth).send(body);
  }

  return { app, repos, mailer, documents, account, upload, submit };
}

describe('sending details for verification', () => {
  test('a business uploads its licence and submits its FSSAI number: pending, nothing private leaks', async () => {
    const t = await setup();
    const biz = await t.account('biz@example.com', 'business');
    const up = await t.upload(biz.auth);
    assert.equal(up.status, 201, JSON.stringify(up.body));
    assert.match(up.body.key, new RegExp(`^users/${biz.id}/.+\\.pdf$`));
    assert.equal(up.body.type, 'application/pdf');

    const res = await t.submit(biz.auth, { fssaiNumber: '1234 5678 9012 34', documentKey: up.body.key });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.verificationStatus, 'pending');
    assert.equal(res.body.fssaiNumber, FSSAI);
    assert.equal(res.body.verificationDocKey, undefined, 'the storage key never leaves the server');
    assert.equal(res.body.verificationDocType, 'application/pdf');
  });

  test('an NGO submits its Darpan ID (lower case is fine)', async () => {
    const t = await setup();
    const ngo = await t.account('ngo@example.com', 'ngo');
    const up = await t.upload(ngo.auth, PNG);
    assert.equal(up.body.type, 'image/png');
    const res = await t.submit(ngo.auth, { registrationId: 'dl/2017/0123456', documentKey: up.body.key });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.registrationId, DARPAN);
  });

  test('the file type comes from its content, not its label', async () => {
    const t = await setup();
    const biz = await t.account('biz@example.com', 'business');
    const res = await t.upload(biz.auth, EXE);
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'document_type');
    assert.equal(sniffDocumentType(Buffer.from('%PDF-1.4')), 'application/pdf');
    assert.equal(sniffDocumentType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  });

  test('wrong numbers are refused with the field named', async () => {
    const t = await setup();
    const biz = await t.account('biz@example.com', 'business');
    const ngo = await t.account('ngo@example.com', 'ngo');
    const bizDoc = (await t.upload(biz.auth)).body.key;
    const ngoDoc = (await t.upload(ngo.auth)).body.key;

    const short = await t.submit(biz.auth, { fssaiNumber: '1234567890123', documentKey: bizDoc });
    assert.equal(short.status, 400);
    assert.equal(short.body.field, 'fssaiNumber');
    const darpan = await t.submit(ngo.auth, { registrationId: '12345', documentKey: ngoDoc });
    assert.equal(darpan.status, 400);
    assert.equal(darpan.body.field, 'registrationId');
  });

  test("nobody can attach someone else's document, or one that was never uploaded", async () => {
    const t = await setup();
    const a = await t.account('a@example.com', 'business');
    const b = await t.account('b@example.com', 'business');
    const aDoc = (await t.upload(a.auth)).body.key;

    const stolen = await t.submit(b.auth, { fssaiNumber: FSSAI, documentKey: aDoc });
    assert.equal(stolen.status, 400);
    assert.equal(stolen.body.code, 'document_missing');
    const invented = await t.submit(b.auth, { fssaiNumber: FSSAI, documentKey: `users/${b.id}/nothing.pdf` });
    assert.equal(invented.status, 400);
    assert.equal(invented.body.code, 'document_missing');
  });

  test('buyers are not verified this way', async () => {
    const t = await setup();
    const buyer = await t.account('buyer@example.com', 'buyer');
    assert.equal((await t.upload(buyer.auth)).status, 403);
    assert.equal((await t.submit(buyer.auth, { documentKey: 'x' })).status, 403);
  });

  test('a pending or verified account cannot submit again', async () => {
    const t = await setup();
    const biz = await t.account('biz@example.com', 'business');
    const key = (await t.upload(biz.auth)).body.key;
    assert.equal((await t.submit(biz.auth, { fssaiNumber: FSSAI, documentKey: key })).status, 200);
    const again = await t.submit(biz.auth, { fssaiNumber: '99999999999999', documentKey: key });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'already_pending');
    assert.equal((await t.repos.users.findById(biz.id))?.fssaiNumber, FSSAI, 'the pending number is unchanged');
  });

  test('two submissions at the same moment: exactly one wins (guarded update)', async () => {
    const t = await setup();
    const biz = await t.account('biz@example.com', 'business');
    const key = (await t.upload(biz.auth)).body.key;
    const user = (await t.repos.users.findById(biz.id))!;
    const input = { verificationDocKey: key, verificationDocType: 'application/pdf' as const, submittedAt: new Date().toISOString() };
    const results = await Promise.all([
      t.repos.users.submitVerification(user.id, { ...input, fssaiNumber: FSSAI }),
      t.repos.users.submitVerification(user.id, { ...input, fssaiNumber: '99999999999999' }),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
  });

  test('a checked business cannot quietly rename itself afterwards', async () => {
    const t = await setup();
    const biz = await t.account('biz@example.com', 'business');
    const key = (await t.upload(biz.auth)).body.key;
    await t.submit(biz.auth, { fssaiNumber: FSSAI, documentKey: key });
    const rename = await request(t.app).patch('/v1/auth/me').set('authorization', biz.auth).send({ businessName: 'Someone Else' });
    assert.equal(rename.status, 409);
    assert.equal(rename.body.code, 'details_locked');
    const phone = await request(t.app).patch('/v1/auth/me').set('authorization', biz.auth).send({ phone: '+91 98765 43210' });
    assert.equal(phone.status, 200, 'other details still change');
  });
});

describe('the admin queue', () => {
  async function pending() {
    const t = await setup();
    const admin = await t.account('admin@example.com', 'buyer', { isAdmin: true });
    const biz = await t.account('biz@example.com', 'business', { language: 'hi' });
    const key = (await t.upload(biz.auth)).body.key;
    await t.submit(biz.auth, { fssaiNumber: FSSAI, documentKey: key });
    return { ...t, admin, biz };
  }

  test('only admins see the queue, the documents and the decisions', async () => {
    const t = await pending();
    const other = await t.account('other@example.com', 'business');
    for (const [method, path] of [
      ['get', '/v1/admin/verifications'],
      ['get', `/v1/admin/verifications/${t.biz.id}/document`],
      ['post', `/v1/admin/verifications/${t.biz.id}/approve`],
    ] as const) {
      const res = await request(t.app)[method](path).set('authorization', other.auth);
      assert.equal(res.status, 403, `${method} ${path}`);
      assert.equal(res.body.code, 'not_admin');
      assert.equal((await request(t.app)[method](path)).status, 401, `${method} ${path} signed out`);
    }
  });

  test('the admin sees the application and downloads the exact file', async () => {
    const t = await pending();
    const list = await request(t.app).get('/v1/admin/verifications').set('authorization', t.admin.auth);
    assert.equal(list.status, 200);
    assert.equal(list.body.items.length, 1);
    assert.equal(list.body.items[0].fssaiNumber, FSSAI);
    assert.equal(list.body.items[0].businessName, 'Sharma Dhaba');
    assert.equal(list.body.items[0].verificationDocKey, undefined);

    const file = await request(t.app)
      .get(`/v1/admin/verifications/${t.biz.id}/document`)
      .set('authorization', t.admin.auth)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    assert.equal(file.status, 200);
    assert.equal(file.headers['content-type'], 'application/pdf');
    assert.match(file.headers['content-disposition'] ?? '', /^attachment/);
    assert.equal(file.headers['cache-control'], 'no-store');
    assert.equal((file.body as Buffer).toString(), '%PDF-1.7\nfake licence\n');
  });

  test('approve: verified, out of the queue, permission follows, email in their language', async () => {
    const t = await pending();
    const res = await request(t.app).post(`/v1/admin/verifications/${t.biz.id}/approve`).set('authorization', t.admin.auth);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.verificationStatus, 'verified');
    assert.ok(res.body.verifiedAt);
    const list = await request(t.app).get('/v1/admin/verifications').set('authorization', t.admin.auth);
    assert.equal(list.body.items.length, 0);
    assert.match(t.mailer.latestTo('biz@example.com')!.subject, /सत्यापित/);

    const again = await request(t.app).post(`/v1/admin/verifications/${t.biz.id}/approve`).set('authorization', t.admin.auth);
    assert.equal(again.status, 409, 'a decision is made once');
    assert.equal(again.body.code, 'not_pending');
  });

  test('reject: reason required, shown to the applicant, who can then fix and resubmit', async () => {
    const t = await pending();
    const noReason = await request(t.app).post(`/v1/admin/verifications/${t.biz.id}/reject`).set('authorization', t.admin.auth).send({});
    assert.equal(noReason.status, 400);

    const reason = 'The licence photo is blurred.';
    const res = await request(t.app).post(`/v1/admin/verifications/${t.biz.id}/reject`).set('authorization', t.admin.auth).send({ reason });
    assert.equal(res.status, 200);
    assert.equal(res.body.verificationStatus, 'rejected');
    assert.equal(res.body.verificationNote, reason);
    assert.match(t.mailer.latestTo('biz@example.com')!.text, /The licence photo is blurred\./);

    const key = (await t.upload(t.biz.auth)).body.key;
    const resubmit = await t.submit(t.biz.auth, { fssaiNumber: FSSAI, documentKey: key });
    assert.equal(resubmit.status, 200);
    assert.equal(resubmit.body.verificationStatus, 'pending');
    assert.equal(resubmit.body.verificationNote, undefined, 'the old reason is cleared');
  });

  test('two admins deciding at once: one decision wins', async () => {
    const t = await pending();
    const results = await Promise.all([
      t.repos.users.decideVerification(t.biz.id, { status: 'verified', at: new Date().toISOString() }),
      t.repos.users.decideVerification(t.biz.id, { status: 'rejected', note: 'no' }),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
  });

  test('a failed email does not undo the decision', async () => {
    const t = await pending();
    t.mailer.send = async () => {
      throw new Error('mail down');
    };
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => errors.push(args);
    try {
      const res = await request(t.app).post(`/v1/admin/verifications/${t.biz.id}/approve`).set('authorization', t.admin.auth);
      assert.equal(res.status, 200);
    } finally {
      console.error = original;
    }
    assert.equal((await t.repos.users.findById(t.biz.id))?.verificationStatus, 'verified');
    assert.doesNotMatch(JSON.stringify(errors), /biz@example\.com/, 'the address is masked in the log');
  });
});

describe('the admin overview', () => {
  test('admins only; counts accounts by role and the queue, nothing personal', async () => {
    const t = await setup();
    const admin = await t.account('admin@example.com', 'buyer', { isAdmin: true });
    await t.account('b2@example.com', 'buyer');
    await t.account('ngo@example.com', 'ngo');
    const biz = await t.account('biz@example.com', 'business');
    const key = (await t.upload(biz.auth)).body.key;
    await t.submit(biz.auth, { fssaiNumber: FSSAI, documentKey: key });

    assert.equal((await request(t.app).get('/v1/admin/overview').set('authorization', biz.auth)).status, 403);
    assert.equal((await request(t.app).get('/v1/admin/overview')).status, 401);
    const res = await request(t.app).get('/v1/admin/overview').set('authorization', admin.auth);
    assert.equal(res.status, 200);
    const { week, ...counts } = res.body;
    assert.deepEqual(counts, { accounts: { buyer: 2, ngo: 1, business: 1 }, pendingVerifications: 1, listingsLive: 0, pickupsToday: 0, servingsRescued: 0 });
    assert.equal(week.length, 7);
    assert.equal(week[6].signups, 4, 'the four accounts made today');
    assert.ok(!JSON.stringify(res.body).includes('@'), 'no email addresses');
  });

  test('the last 7 days by Indian calendar day: sign-ups, pickups and servings; older ignored', () => {
    const now = new Date('2026-11-25T20:00:00Z'); // 1:30 am on 26 Nov in India
    const week = lastSevenIndianDays(
      ['2026-11-25T19:00:00Z', '2026-11-25T10:00:00Z', '2026-11-19T19:00:00Z', '2026-11-19T17:00:00Z'],
      [{ collectedAt: '2026-11-25T18:45:00Z', quantity: 3 }, { collectedAt: '2026-11-25T18:15:00Z', quantity: 2 }],
      now,
    );
    assert.deepEqual(week.map((d) => d.day), ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']);
    assert.deepEqual(week.map((d) => d.signups), [1, 0, 0, 0, 0, 1, 1]); // 19 Nov 17:00 UTC is 22:30 on the 19th: out
    assert.deepEqual(week.map((d) => d.servings), [0, 0, 0, 0, 0, 2, 3]); // 18:15 UTC is 23:45 on the 25th
    assert.deepEqual(week.map((d) => d.pickups), [0, 0, 0, 0, 0, 1, 1]);
  });

  test('"today" starts at midnight in India (UTC+5:30), not midnight UTC', () => {
    assert.equal(startOfIndianDay(new Date('2026-11-25T20:00:00Z')), '2026-11-25T18:30:00.000Z'); // 1:30 am on the 26th in India
    assert.equal(startOfIndianDay(new Date('2026-11-25T10:00:00Z')), '2026-11-24T18:30:00.000Z'); // 3:30 pm on the 25th
  });
});

describe('where documents may be kept', () => {
  test('production refuses to run without private Azure storage, or with a wrong address', async () => {
    const { PRODUCTION, startWith } = await import('./start-env.js');
    const none = startWith({ ...PRODUCTION, DOCUMENTS_PROVIDER: '' });
    assert.notEqual(none.status, 0);
    assert.match(none.stderr, /DOCUMENTS_PROVIDER must be "azure" in production/);
    const memory = startWith({ ...PRODUCTION, DOCUMENTS_PROVIDER: 'memory' });
    assert.notEqual(memory.status, 0);
    const bad = startWith({ ...PRODUCTION, DOCUMENTS_ACCOUNT_URL: 'https://evil.example.com' });
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr, /must look like https:\/\/<account>\.blob\.core\.windows\.net/);
    const ok = startWith(PRODUCTION);
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /docs\s+Azure, https:\/\/annapurnadocs\.blob\.core\.windows\.net\/verification-docs/);
  });
});

describe('ADMIN_EMAILS on sign-up', () => {
  test('a listed address becomes admin when it proves its email; others do not', async () => {
    const repos = createMemoryRepositories();
    const mailer = new MemoryMailer();
    const app = createApp(repos, { mailer, documents: new MemoryDocumentStore(), adminEmails: ['boss@example.com'], authRateLimit: 10_000, emailRateLimit: 10_000 });
    for (const email of ['boss@example.com', 'someone@example.com']) {
      await request(app).post('/v1/auth/register').send({ name: 'Test', email, password: 'longenough', accountType: 'buyer' });
      const code = /\b(\d{6})\b/.exec(mailer.latestTo(email)!.text)![1];
      const res = await request(app).post('/v1/auth/verify-email').send({ email, code });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.equal(res.body.user.isAdmin, email === 'boss@example.com' ? true : undefined, email);
    }
  });
});

describe('NGOs without an NGO Darpan ID', () => {
  test('a trust, society or Section 8 company applies with its registration number and certificate', async () => {
    const t = await setup();
    for (const [email, kind] of [['trust@example.com', 'trust'], ['society@example.com', 'society'], ['s8@example.com', 'section8']] as const) {
      const ngo = await t.account(email, 'ngo');
      const key = (await t.upload(ngo.auth)).body.key;
      const res = await t.submit(ngo.auth, { registrationKind: kind, registrationId: ' e-4521 / 2019 ', documentKey: key });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.equal(res.body.registrationKind, kind);
      assert.equal(res.body.registrationId, 'E-4521 / 2019');
    }
  });

  test('the admin queue says which NGOs have no Darpan ID (they get 2 free donations, then pay)', async () => {
    const t = await setup();
    const admin = await t.account('admin@example.com', 'buyer', { isAdmin: true });
    const darpan = await t.account('darpan@example.com', 'ngo');
    const trust = await t.account('trust@example.com', 'ngo');
    await t.submit(darpan.auth, { registrationId: DARPAN, documentKey: (await t.upload(darpan.auth)).body.key });
    await t.submit(trust.auth, { registrationKind: 'trust', registrationId: 'IV-123/2015', documentKey: (await t.upload(trust.auth)).body.key });
    const list = await request(t.app).get('/v1/admin/verifications').set('authorization', admin.auth);
    const kinds = Object.fromEntries(list.body.items.map((i: { email: string; registrationKind: string }) => [i.email, i.registrationKind]));
    assert.deepEqual(kinds, { 'darpan@example.com': 'darpan', 'trust@example.com': 'trust' });
  });

  test('an unknown kind or a nonsense number is refused', async () => {
    const t = await setup();
    const ngo = await t.account('ngo@example.com', 'ngo');
    const key = (await t.upload(ngo.auth)).body.key;
    const kind = await t.submit(ngo.auth, { registrationKind: 'company', registrationId: 'U12345', documentKey: key });
    assert.equal(kind.status, 400);
    assert.equal(kind.body.field, 'registrationKind');
    const number = await t.submit(ngo.auth, { registrationKind: 'trust', registrationId: '#', documentKey: key });
    assert.equal(number.status, 400);
    assert.equal(number.body.code, 'registration_invalid');
    const darpanStillChecked = await t.submit(ngo.auth, { registrationKind: 'darpan', registrationId: 'IV-123/2015', documentKey: key });
    assert.equal(darpanStillChecked.status, 400);
    assert.equal(darpanStillChecked.body.code, 'darpan_invalid');
  });
});
