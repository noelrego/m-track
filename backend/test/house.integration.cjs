// Uses a disposable local database; production and development records are untouched.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const request = require('supertest');
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');
const { getConnectionToken, getModelToken } = require('@nestjs/mongoose');
const { JwtService } = require('@nestjs/jwt');

const database = `m_track_house_test_${randomUUID().replaceAll('-', '')}`;
const mongoHost = process.env.HOUSE_TEST_MONGO_HOST || 'mongo:27017';
if (!['mongo:27017', '127.0.0.1:27017', 'localhost:27017'].includes(mongoHost)) {
  throw new Error('Integration tests require local MongoDB');
}
process.env.MONGO_URI = `mongodb://${mongoHost}/${database}`;
process.env.JWT_SECRET = randomUUID();
process.env.LOG_LEVEL = 'error';
const { AppModule } = require('../dist/app.module');

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  const connection = app.get(getConnectionToken());
  try {
    await app.init();
    assert.equal(connection.name, database);
    const users = app.get(getModelToken('User'));
    const categories = app.get(getModelToken('Category'));
    const expenses = app.get(getModelToken('Expense'));
    const user = await users.create({
      username: 'housetester',
      emailId: 'house-test@example.test',
      firstName: 'Test',
      passwordHash: 'unused-test-hash',
      role: 'user',
      featureAccess: { houseConstruction: true },
    });
    const admin = await users.create({
      username: 'houseadmin',
      emailId: 'house-admin@example.test',
      firstName: 'Admin',
      passwordHash: 'unused-test-hash',
      role: 'admin',
    });
    const token = app.get(JwtService).sign({ sub: user.id, role: 'user' });
    const adminToken = app.get(JwtService).sign({ sub: admin.id, role: 'admin' });
    const api = request(app.getHttpServer());
    const call = (method, path, body, auth = token) => {
      const req = api[method](`/api${path}`).set('Authorization', `Bearer ${auth}`);
      return body === undefined ? req : req.send(body);
    };
    assert.equal(connection.name, database);
    const read = async (who = token) => (await call('get', '/house', undefined, who).expect(200)).body;
    await api.get('/api/house').expect(401);
    assert.deepEqual(await read(), { project: {}, bills: [] });
    await call('patch', '/house/budget', { budgetPaise: 400000000 }).expect(200);
    await call('patch', '/house/stage', { stage: 'water', progress: 100 }).expect(200);
    await call('patch', '/house/stage', { stage: 'structure', progress: 15 }).expect(200);
    await call('patch', '/house/stage', { stage: 'land', progress: 101 }).expect(400);
    const date = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const cash = { requestId: randomUUID(), amountPaise: 500000, date, method: 'Cash' };
    const marble = {
      requestId: randomUUID(),
      description: 'Flooring marble',
      date,
      totalPaise: 10000000,
      allocations: [{ area: 'finishes', detail: 'Flooring', type: 'materials', amountPaise: 10000000 }],
      payment: cash,
    };
    const pdf = Buffer.from('%PDF-1.4\n%%EOF');
    const create = '/house/bills';
    const upload = (path, data) =>
      call('post', path).field('payload', JSON.stringify(data)).attach('receipt', pdf, 'receipt.pdf');
    await call('post', create, { ...marble, totalPaise: 99 }).expect(400);
    await call('post', create, { ...marble, payment: { ...cash, amountPaise: 10000001 } }).expect(400);
    await call('post', create, { ...marble, date: '2026-02-30' }).expect(400);
    await call('post', create, { ...marble, owner: admin.id }).expect(400);
    await upload(create, marble).attach('paymentReceipt', pdf, 'proof.pdf').expect(415);
    const local = () => 'local-' + randomUUID().replaceAll('-', '') + '-' + 'a'.repeat(64) + '.pdf';
    for (const receipt of [
      '../evil.pdf',
      'data:application/pdf;base64,abcd',
      user.id,
      {},
      null,
      local() + '/file',
    ]) {
      await call('post', create, { ...marble, receipt }).expect(400);
      await call('post', create, { ...marble, payment: { ...cash, receipt } }).expect(400);
    }
    const refs = [local(), local(), local()];
    const id = (
      await call('post', create, {
        ...marble,
        receipt: refs[0],
        payment: { ...cash, receipt: refs[1] },
      }).expect(201)
    ).body._id;
    await call('post', create, marble).expect(201);
    const paymentPath = create + '/' + id + '/payments';
    const first = await read();
    assert.deepEqual(first.project, {
      stage: 'structure',
      progress: { water: 100, structure: 15 },
      budgetPaise: 400000000,
    });
    assert.equal(first.bills.length, 1);
    assert.equal(first.bills[0].totalPaise - first.bills[0].payments[0].amountPaise, 9500000);
    const upi = {
      requestId: randomUUID(),
      amountPaise: 9500000,
      date: tomorrow,
      method: 'UPI',
      reference: 'test',
    };
    await call('post', paymentPath, upi, adminToken).expect(404);
    await call('post', paymentPath, { ...upi, amountPaise: 9500001 }).expect(400);
    await upload(paymentPath, upi).expect(415);
    await call('post', paymentPath, { ...upi, receipt: refs[2] }).expect(201);
    await call('post', paymentPath, upi).expect(201);
    await call('post', paymentPath, { ...cash, requestId: randomUUID() }).expect(400);
    const closed = (await read()).bills[0];
    assert.equal(closed.payments.length, 2);
    const raw = await connection.collection('house_bills').findOne({ owner: user.id });
    assert.deepEqual([raw.receipt, ...raw.payments.map((p) => p.receipt)], refs);
    assert.equal(await connection.collection('house_receipts').countDocuments(), 0);
    assert.deepEqual(
      closed.payments.map((p) => p.method),
      ['Cash', 'UPI'],
    );
    assert.equal(closed.payments[1].date, tomorrow);
    assert.equal(
      closed.payments.reduce((s, p) => s + p.amountPaise, 0),
      closed.totalPaise,
    );
    assert.equal(new Set([closed.receipt, ...closed.payments.map((p) => p.receipt)]).size, 3);
    for (const receipt of [closed.receipt, closed.payments[0].receipt, closed.payments[1].receipt]) {
      const path = '/house/receipts/' + receipt;
      await call('get', path).expect(404);
      await call('get', path, undefined, adminToken).expect(404);
    }
    assert.deepEqual(await read(adminToken), { project: {}, bills: [] });
    const split = {
      ...marble,
      requestId: randomUUID(),
      description: 'Borewell',
      payment: undefined,
      allocations: [
        { area: 'water', detail: 'Borewell', type: 'fees', amountPaise: 6000000 },
        { area: 'water', detail: 'Borewell', type: 'materials', amountPaise: 4000000 },
      ],
    };
    // Revocation applies to the original token and never deletes project data.
    const beforeRevoke = await read();
    const grants = (enabled) =>
      call(
        'patch',
        '/admin/users/' + user.id,
        { featureAccess: { houseConstruction: enabled } },
        adminToken,
      ).expect(200);
    await grants(false);
    await call('get', '/house').expect(403);
    await call('patch', '/house/budget', { budgetPaise: 1 }).expect(403);
    await call('patch', '/house/stage', { stage: 'water', progress: 0 }).expect(403);
    await upload(create, split).expect(403);
    await upload(paymentPath, upi).expect(403);
    for (const id of [closed.receipt, ...closed.payments.map((p) => p.receipt)]) {
      await call('get', '/house/receipts/' + id).expect(403);
    }
    await grants(true);
    assert.deepEqual(await read(), beforeRevoke);
    for (const id of [closed.receipt, ...closed.payments.map((p) => p.receipt)]) {
      await call('get', '/house/receipts/' + id).expect(404);
    }
    const other = (await call('post', create, split).expect(201)).body._id;
    const results = await Promise.all(
      [1, 2].map(() =>
        call('post', create + '/' + other + '/payments', { ...upi, requestId: randomUUID() }),
      ),
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 400]);
    assert.equal((await read()).bills.find((b) => b._id === other).payments.length, 1);
    await require('./house-changes.cjs')({
      connection,
      read,
      call,
      user,
      admin,
      adminToken,
      grants,
      cash,
      upi,
      marble,
      pdf,
    });
    assert.equal(await expenses.countDocuments(), 0);
    assert.equal(await categories.countDocuments(), 0);
    const trend = (await call('get', '/report/current-year/monthly-expenses?months=5').expect(200))
      .body;
    assert(trend.months.every((m) => m.totalPaise === 0));
    console.log(
      'PASS house persistence, budget, stages, split, payment race, receipts, ownership and report isolation',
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
