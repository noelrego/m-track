// Only disposable local records. All provider traffic is replaced before the app loads.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { inspect } = require('node:util');
const request = require('supertest');
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');
const { getConnectionToken, getModelToken } = require('@nestjs/mongoose');
const { JwtService } = require('@nestjs/jwt');

const database = 'm_track_access_test_' + randomUUID().replaceAll('-', '');
const host = process.env.ACCESS_TEST_MONGO_HOST || 'mongo:27017';
assert(['mongo:27017', 'localhost:27017', '127.0.0.1:27017'].includes(host));
Object.assign(process.env, {
  MONGO_URI: 'mongodb://' + host + '/' + database,
  JWT_SECRET: randomUUID(),
  OPENROUTER_API_KEY: 'test-only-secret',
  OPENROUTER_BASE_URL: 'https://example.invalid',
  AI_ASSIST_DAILY_LIMIT: '3',
});

const aiPath = '/aiassist/expense-draft';
const input = { message: 'private-message', currentDraft: { note: 'private-context' } };
const extraction = {
  amountPaise: 12300,
  categoryKey: 'needs',
  date: '2026-12-21',
  missingFields: [],
  confidence: 1,
  note: 'private-note',
  tagNames: ['private-tag'],
  replyText: 'private-reply',
};
const answer = JSON.stringify({ choices: [{ message: { content: JSON.stringify(extraction) } }] });
let calls = 0;
const replies = [];
const requests = [];
global.fetch = async (url, init) => {
  calls++;
  requests.push({ url, body: init.body });
  const next = replies.shift() ?? [200, answer];
  if (next instanceof Error) throw next;
  return new Response(next[1], { status: next[0] });
};
const { AppModule } = require('../dist/app.module');
const { AppLogger } = require('../dist/common');
const { AiUsage } = require('../dist/aiassist/ai-usage');

const access = (houseConstruction, aiAssist) => ({ houseConstruction, aiAssist });
const both = access(true, true),
  neither = access(false, false);
async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  const connection = app.get(getConnectionToken());
  const model = (name) => app.get(getModelToken(name));
  const logs = [];
  const logger = app.get(AppLogger);
  for (const level of ['info', 'debug', 'warn', 'error', 'log', 'verbose']) {
    logger[level] = (...args) => logs.push(inspect(args, { depth: null }));
  }
  try {
    assert.equal(connection.name, database);
    await app.init();
    const users = model('User');
    const legacy = (username, role, extra = {}) =>
      users.create({
        username,
        emailId: username + '@example.test',
        role,
        firstName: 'Test',
        passwordHash: 'unused',
        ...extra,
      });
    const root = await legacy('root', 'admin', { isRootAdmin: true });
    const admin = await legacy('manager', 'admin');
    const regular = await legacy('legacy', 'user');
    const sign = (user) =>
      app.get(JwtService).sign({ sub: user.id, role: user.role, isRootAdmin: user.isRootAdmin });
    const rootToken = sign(root),
      managerToken = sign(admin),
      oldToken = sign(regular);
    const api = request(app.getHttpServer());
    const call = (token, method, path, data) => {
      const req = api[method]('/api' + path).set('Authorization', 'Bearer ' + token);
      return data === undefined ? req : req.send(data);
    };
    const me = async (token) => (await call(token, 'get', '/me').expect(200)).body.user;
    const adminPath = '/admin/users';
    const update = (id, patch, token = rootToken) => call(token, 'patch', adminPath + '/' + id, patch);
    const flags = (id, featureAccess, token) => update(id, { featureAccess }, token);
    const ai = (token) => call(token, 'post', aiPath, input);
    const raw = () => users.collection.find().sort({ _id: 1 }).toArray();
    const snapshots = await raw();
    assert(snapshots.every((u) => !Object.hasOwn(u, 'featureAccess')));
    for (const token of [rootToken, managerToken]) {
      const current = await me(token);
      assert.deepEqual(current.featureAccess, both);
      assert.deepEqual(
        current.featureCatalog.map((f) => f.key),
        Object.keys(both),
      );
      await call(token, 'get', '/house').expect(200);
    }
    const old = await me(oldToken);
    assert.deepEqual(old.featureAccess, neither);
    assert(!old.featureCatalog);
    const listed = (await call(managerToken, 'get', adminPath).expect(200)).body;
    assert.deepEqual(listed.find((u) => u.id === root.id).featureAccess, both);
    assert.deepEqual(listed.find((u) => u.id === regular.id).featureAccess, neither);
    assert.deepEqual(await raw(), snapshots);
    await api
      .post('/api' + aiPath)
      .send(input)
      .expect(401);
    await call(oldToken, 'get', '/house').expect(403);
    await ai(oldToken).expect(403);
    await call(oldToken, 'get', adminPath).expect(403);
    await call(oldToken, 'post', adminPath, {}).expect(403);
    await flags(regular.id, both, oldToken).expect(403);
    await update(regular.id, { role: 'admin' }, oldToken).expect(403);
    await flags(root.id, neither, managerToken).expect(403);
    await flags(admin.id, neither, managerToken).expect(403);
    await call(managerToken, 'patch', adminPath + '/' + root.id + '/deactivate').expect(403);
    assert.equal(calls, 0);

    const category = await model('Category').create({
      name: 'private-category',
      normalizedName: 'needs',
    });
    await model('Tag').create({
      name: 'other-owner-tag',
      normalizedName: 'other-owner-tag',
      ownerUserId: admin.id,
    });
    await model('Tag').create({
      name: 'private-tag',
      normalizedName: 'private-tag',
      ownerUserId: regular.id,
    });
    const date = new Date().toISOString().slice(0, 10);
    const summary = async () =>
      (await call(oldToken, 'get', '/expenses/monthly-summary?month=' + date.slice(0, 7)).expect(200))
        .body;
    await call(oldToken, 'post', '/expenses', {
      categoryId: category.id,
      amountPaise: 74100,
      date,
      note: 'Existing expense',
      tagIds: [],
    }).expect(201);
    const baseline = await summary();
    assert.equal(baseline.totalPaise, 74100);
    const originals = await model('Expense').find().lean();

    const create = (username, featureAccess, role = 'user') => {
      const password = randomUUID();
      return { username, password, emailid: username + '@example.test', role, featureAccess };
    };
    for (const invalid of [
      null,
      [],
      false,
      'aiAssist',
      { unknown: true },
      { aiAssist: 1 },
      { houseConstruction: 'false' },
      { aiAssist: null },
      { houseConstruction: {} },
    ]) {
      await flags(regular.id, invalid).expect(400);
      await call(rootToken, 'post', adminPath, create('invalid', invalid)).expect(400);
    }
    await update(regular.id, { isRootAdmin: true }).expect(400);
    await update(regular.id, { 'featureAccess.aiAssist': true }).expect(400);
    const states = [neither, access(true, false), access(false, true), both];
    for (const [index, state] of states.entries()) {
      const body = create('friend' + index, index === 0 ? undefined : state);
      const result = (await call(managerToken, 'post', adminPath, body).expect(201)).body;
      assert.deepEqual(result.featureAccess, state);
      assert.equal(result.role, 'user');
      const session = (
        await api
          .post('/api/login')
          .send({ username: body.username, password: body.password })
          .expect(201)
      ).body;
      assert.deepEqual(session.user.featureAccess, state);
      assert.deepEqual((await me(session.token)).featureAccess, state);
      await call(session.token, 'get', '/house').expect(state.houseConstruction ? 200 : 403);
      const before = calls;
      await ai(session.token).expect(state.aiAssist ? 201 : 403);
      assert.equal(calls - before, Number(state.aiAssist));
      await flags(result.id, both, session.token).expect(403);
    }
    const newAdmin = (
      await call(rootToken, 'post', adminPath, create('anotheradmin', undefined, 'admin')).expect(201)
    ).body;
    assert.deepEqual(newAdmin.featureAccess, both);
    await flags(newAdmin.id, { aiAssist: false }).expect(200);
    const demoted = (await update(newAdmin.id, { role: 'user' }).expect(200)).body;
    assert.deepEqual(demoted.featureAccess, neither);
    assert.deepEqual(demoted.featureOverrides, { aiAssist: false });
    const promoted = (await update(newAdmin.id, { role: 'admin' }).expect(200)).body;
    assert.deepEqual(promoted.featureAccess, access(true, false));
    await users.collection.updateOne(
      { _id: regular._id },
      { $set: { 'featureAccess.futureOption': true } },
    );
    await flags(regular.id, { houseConstruction: true }, managerToken).expect(200);
    assert.deepEqual((await me(oldToken)).featureAccess, access(true, false));
    await call(oldToken, 'get', '/house').expect(200);
    await flags(regular.id, { aiAssist: true }).expect(200);
    await update(regular.id, { firstName: 'Updated' }).expect(200);
    await flags(regular.id, {}).expect(200);
    assert.deepEqual((await me(oldToken)).featureAccess, both);
    await flags(regular.id, { houseConstruction: false }).expect(200);
    await call(oldToken, 'get', '/house').expect(403);
    const stored = await users.collection.findOne({ _id: regular._id });
    assert.deepEqual(stored.featureAccess, {
      futureOption: true,
      houseConstruction: false,
      aiAssist: true,
    });
    assert.equal(stored.role, 'user');
    assert.equal(stored.firstName, 'Updated');
    assert.deepEqual((await me(oldToken)).featureAccess, access(false, true));

    replies.push([400, 'response_format private-provider-error'], [200, answer]);
    const successful = await ai(oldToken).expect(201);
    assert.equal(successful.body.draft.note, 'private-note');
    const sent = requests.at(-1).body;
    assert(!sent.includes('other-owner-tag'));
    for (const field of ['private-message', 'private-context', 'private-tag', 'private-category'])
      assert(sent.includes(field));
    assert.equal(successful.body.draft.tags[0].name, 'private-tag');
    const beforeDeny = calls;
    await flags(regular.id, { aiAssist: false }).expect(200);
    await ai(oldToken).expect(403);
    assert.equal(calls, beforeDeny);
    await flags(regular.id, { aiAssist: true }).expect(200);
    replies.push([502, 'private-provider-error'], new Error('private-network'));
    for (let i = 0; i < 2; i++) {
      const failure = await ai(oldToken).expect(502);
      assert(!failure.text.includes('private-'));
    }
    await ai(oldToken).expect(429);
    assert.equal(calls, beforeDeny + 2);
    const counter = await model('AiDailyUsage')
      .findOne({ _id: regular.id + ':' + date })
      .lean();
    assert.equal(counter.count, 3);
    assert.deepEqual(Object.keys(counter).sort(), ['_id', 'count', 'expiresAt']);
    assert.equal(counter.expiresAt.toISOString().slice(11), '00:00:00.000Z');

    replies.push(
      [200, 'private-invalid-json'],
      [200, JSON.stringify({ choices: [{ message: { content: 'private-invalid-content' } }] })],
      [200, JSON.stringify({ choices: [{ message: { content: { invalid: 'private-shape' } } }] })],
    );
    for (let i = 0; i < 3; i++) {
      const error = await ai(managerToken).expect(502);
      assert(!error.text.includes('private-'));
    }
    const beforeRace = calls;
    const race = await Promise.all(Array.from({ length: 6 }, () => ai(rootToken)));
    assert.deepEqual(race.map((r) => r.status).sort(), [201, 201, 201, 429, 429, 429]);
    assert.equal(calls, beforeRace + 3);
    assert(logs.some((l) => l.includes('AI provider request completed')));
    assert(
      !logs.some((l) => /private-|test-only-secret|other-owner-tag|Bearer |chat\/completions/.test(l)),
      'Sensitive AI data appeared in logs',
    );

    const tomorrow = new Date(Date.now() + 86400000);
    await app.get(AiUsage).reserve(regular.id, tomorrow);
    assert.equal(
      await model('AiDailyUsage').countDocuments({
        _id: regular.id + ':' + tomorrow.toISOString().slice(0, 10),
      }),
      1,
    );

    await update(admin.id, { role: 'user' }).expect(200);
    await call(managerToken, 'get', adminPath).expect(403);
    await flags(regular.id, both, managerToken).expect(403);
    await call(managerToken, 'get', '/house').expect(403);
    assert.deepEqual((await me(managerToken)).featureAccess, neither);
    await update(admin.id, { role: 'admin' }).expect(200);
    await flags(admin.id, { houseConstruction: false }).expect(200);
    assert.deepEqual((await me(managerToken)).featureAccess, access(false, true));
    await call(managerToken, 'get', adminPath).expect(200);
    await flags(admin.id, { houseConstruction: true }, managerToken).expect(403);
    await call(rootToken, 'patch', adminPath + '/' + admin.id + '/deactivate').expect(200);
    const noMoreCalls = calls;
    await flags(regular.id, both, managerToken).expect(401);
    await call(managerToken, 'post', adminPath, create('inactive')).expect(401);
    await call(managerToken, 'get', '/me').expect(401);
    await call(managerToken, 'get', '/house').expect(401);
    await ai(managerToken).expect(401);
    assert.equal(calls, noMoreCalls);
    assert(requests.every((r) => r.url === 'https://example.invalid/chat/completions'));
    assert.equal(replies.length, 0);
    assert.deepEqual(await summary(), baseline);
    assert.deepEqual(await model('Expense').find().lean(), originals);
    console.log(
      'PASS feature defaults, grant combinations, live revocation, role changes, privacy, AI limits and original expenses',
    );
  } finally {
    assert.equal(connection.name, database);
    await connection.dropDatabase();
    await app.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
