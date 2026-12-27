// Uses a disposable local database; production and development records are untouched.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const request = require('supertest');
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');
const { getConnectionToken, getModelToken } = require('@nestjs/mongoose');
const { JwtService } = require('@nestjs/jwt');

const database = `m_track_journal_test_${randomUUID().replaceAll('-', '')}`;
const mongoHost = process.env.JOURNAL_TEST_MONGO_HOST || 'mongo:27017';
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
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  const connection = app.get(getConnectionToken());
  try {
    await app.init();
    const users = app.get(getModelToken('User'));
    const categories = app.get(getModelToken('Category'));
    const expenses = app.get(getModelToken('Expense'));
    const journals = app.get(getModelToken('SpendingJournal'));
    const user = await users.create({ username: 'journaltester', emailId: 'journal-test@example.test', firstName: 'Test', passwordHash: 'unused-test-hash', role: 'user' });
    const admin = await users.create({ username: 'journaladmin', emailId: 'journal-admin@example.test', firstName: 'Admin', passwordHash: 'unused-test-hash', role: 'admin' });
    const token = app.get(JwtService).sign({ sub: user.id, role: 'user' });
    const adminToken = app.get(JwtService).sign({ sub: admin.id, role: 'admin' });
    const api = request(app.getHttpServer());
    const call = (method, path, body, auth = token) => {
      const req = api[method](`/api${path}`).set('Authorization', `Bearer ${auth}`);
      return body === undefined ? req : req.send(body);
    };
    const categoryMap = {};
    for (const key of ['needs', 'wants', 'extra', 'invest', 'rent', 'emis']) {
      categoryMap[key] = await categories.create({ name: key === 'emis' ? 'EMIs' : key[0].toUpperCase() + key.slice(1), normalizedName: key });
    }
    const now = new Date();
    const date = (offset) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 12)).toISOString().slice(0, 10);
    const month = (offset) => date(offset).slice(0, 7);

    // Existing documents have neither journal nor EMI series metadata.
    const legacy = [];
    for (const category of Object.values(categoryMap)) {
      legacy.push(await expenses.create({ ownerUserId: user.id, categoryId: category.id, amountPaise: 1000, spentAt: date(0), monthKey: month(0), tagIds: [], note: 'Original expense' }));
    }
    const originalRecords = await expenses.find().lean();
    const baseline = (await call('get', `/expenses/monthly-summary?month=${month(0)}`).expect(200)).body;
    assert.equal(baseline.totalPaise, 6000);

    const journal = (await call('post', '/spending-journals', { name: '  Dubai trip  ' }).expect(201)).body;
    assert.equal(journal.name, 'Dubai trip');
    assert.equal(journal.totalPaise, 0);
    assert.equal(journal.categories.length, 5);
    const foreignJournal = (await call('post', '/spending-journals', { name: 'Admin trip' }, adminToken).expect(201)).body;
    const entry = (category, amountPaise, offset) => ({ categoryId: categoryMap[category].id, amountPaise, date: date(offset), note: 'Trip entry', tagIds: [] });
    const booking = (await call('post', `/spending-journals/${journal.id}/expenses`, entry('wants', 200000, -1)).expect(201)).body;
    const current = (await call('post', `/spending-journals/${journal.id}/expenses`, entry('needs', 75000, 0)).expect(201)).body;
    await call('post', `/spending-journals/${journal.id}/expenses`, entry('extra', 25000, 1)).expect(201);

    let detail = (await call('get', `/spending-journals/${journal.id}/expenses?limit=1&page=2`).expect(200)).body;
    assert.equal(detail.expenses.length, 1);
    assert.equal(detail.totalPages, 3);
    assert.equal(detail.journal.totalPaise, 300000);
    assert.equal(detail.journal.expenseCount, 3);
    assert.equal(detail.journal.categories.find((c) => c.normalizedName === 'wants').totalPaise, 200000);
    assert.equal(detail.journal.categories.find((c) => c.normalizedName === 'rent').totalPaise, 0);
    assert(!detail.journal.categories.some((c) => c.normalizedName === 'emis'));

    for (const [offset, expected] of [[-1, 200000], [0, 81000], [1, 25000]]) {
      const summary = (await call('get', `/expenses/monthly-summary?month=${month(offset)}`).expect(200)).body;
      assert.equal(summary.totalPaise, expected);
    }
    const trend = (await call('get', '/report/current-year/monthly-expenses?months=5').expect(200)).body;
    assert.equal(trend.months.find((item) => item.monthKey === month(0)).totalPaise, 81000);
    assert.equal(trend.months.find((item) => item.monthKey === month(-1)).totalPaise, 200000);
    const mix = (await call('get', '/report/monthly-expenses/by-category?months=5').expect(200)).body;
    assert.equal(mix.categories.find(c => c.normalizedName === 'rent').months.at(-1).totalPaise, 1000);
    assert.equal(mix.categories.reduce((sum,c) => sum + c.months.at(-1).totalPaise, 0), 81000);
    const ledger = (await call('get', `/expenses?month=${month(0)}`).expect(200)).body;
    assert(ledger.expenses.some((item) => item.id === current.id && item.journalName === 'Dubai trip'));

    // A regular user can use every journal route; an admin cannot access that user's records.
    await call('get', `/spending-journals/${journal.id}/expenses`, undefined, adminToken).expect(404);
    await call('patch', `/spending-journals/${journal.id}`, { name: 'Unauthorized' }, adminToken).expect(404);
    await call('post', `/spending-journals/${foreignJournal.id}/expenses`, entry('needs', 100, 0)).expect(404);
    await call('post', '/expenses', { ...entry('needs', 100, 0), journalId: foreignJournal.id }).expect(404);
    await call('patch', `/expenses/${booking.id}`, { journalId: foreignJournal.id }).expect(404);
    await call('patch', `/spending-journals/${foreignJournal.id}/expenses/${booking.id}`, { amountPaise: 100 }, adminToken).expect(404);
    await call('delete', `/spending-journals/${foreignJournal.id}/expenses/${booking.id}`, undefined, adminToken).expect(404);
    await call('post', `/spending-journals/${journal.id}/expenses`, entry('emis', 100, 0)).expect(400);
    await call('patch', `/expenses/${legacy[5].id}`, { journalId: journal.id }).expect(400);
    await call('patch', `/expenses/${current.id}`, { categoryId: categoryMap.emis.id }).expect(400);
    await call('post', '/spending-journals', { name: '  ' }).expect(400);
    await call('patch', `/spending-journals/${journal.id}`, { name: null }).expect(400);
    await call('get', `/spending-journals/${journal.id}/expenses?limit=0`).expect(400);
    await api.get('/api/spending-journals').expect(401);

    // Linking, moving and unlinking changes grouping without duplicating money.
    await call('patch', `/expenses/${legacy[0].id}`, { journalId: journal.id }).expect(200);
    assert.equal((await call('get', `/expenses/monthly-summary?month=${month(0)}`).expect(200)).body.totalPaise, 81000);
    const second = (await call('post', '/spending-journals', { name: 'Visit home' }).expect(201)).body;
    await call('patch', `/expenses/${legacy[0].id}`, { journalId: second.id }).expect(200);
    await call('patch', `/expenses/${legacy[0].id}`, { journalId: null }).expect(200);
    assert.equal((await expenses.findById(legacy[0].id)).journalId, undefined);

    await call('patch', `/spending-journals/${journal.id}/expenses/${booking.id}`, { amountPaise: 210000, date: date(0), categoryId: categoryMap.extra.id, note: '' }).expect(200);
    detail = (await call('get', `/spending-journals/${journal.id}/expenses`).expect(200)).body;
    assert.equal(detail.journal.totalPaise, 310000);
    assert.equal(detail.journal.categories.find((c) => c.normalizedName === 'extra').totalPaise, 235000);
    await call('patch', `/spending-journals/${journal.id}`, { status: 'completed', name: 'Dubai memories' }).expect(200);
    const options = (await call('get', '/spending-journals/options').expect(200)).body;
    assert.deepEqual(options, [{ id: second.id, name: second.name, status: 'open', expenseCount: 0 }]);
    await call('post', '/expenses', { ...entry('needs', 100, 0), journalId: journal.id }).expect(400);
    await call('post', `/spending-journals/${journal.id}/expenses`, entry('needs', 100, 0)).expect(400);
    await call('patch', `/expenses/${legacy[0].id}`, { journalId: journal.id }).expect(400);
    await call('patch', `/expenses/${booking.id}`, { journalId: journal.id, note: 'Corrected' }).expect(200);
    const overview = (await call('get', '/spending-journals/overview').expect(200)).body;
    assert.equal(overview.totalJournals, 2);
    assert.equal(overview.openJournals, 1);
    assert.equal(overview.completedJournals, 1);
    assert.equal(overview.totalPaise, 310000);
    assert.equal((await call('get', '/spending-journals?status=completed&limit=1').expect(200)).body.total, 1);
    await call('delete', `/spending-journals/${journal.id}/expenses/${current.id}`).expect(200);
    assert.equal((await call('get', `/spending-journals/${journal.id}/expenses`).expect(200)).body.journal.totalPaise, 235000);

    for (const before of originalRecords) {
      const after = await expenses.findById(before._id).lean();
      for (const key of ['amountPaise', 'categoryId', 'monthKey', 'note', 'tagIds', 'spentAt']) assert.deepEqual(after[key], before[key]);
      assert.equal(after.journalId, undefined);
    }
    assert.equal(await journals.countDocuments(), 3);
    console.log('PASS: cross-month totals, reports, pagination, category splits, edits/deletion, journal linking, ownership, validation, and legacy data compatibility.');
  } finally {
    assert.equal(connection.name, database);
    await connection.dropDatabase();
    await app.close();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
