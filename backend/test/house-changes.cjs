// Runs inside house.integration.cjs, using only its disposable database and synthetic owners.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Types } = require('mongoose');

module.exports = async function checkChanges({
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
}) {
  assert.match(connection.name, /^m_track_house_test_[a-f0-9]{32}$/);
  const bills = connection.collection('house_bills');
  const receipts = connection.collection('house_receipts');
  const previous = await read();
  const originalFiles = await receipts.countDocuments();
  const proof = async (owner = user.id) =>
    (await receipts.insertOne({ owner, mime: 'application/pdf', data: pdf })).insertedId.toString();
  const stored = (id) => receipts.findOne({ _id: new Types.ObjectId(id) });
  const gone = async (...ids) => {
    for (const id of ids) {
      if (id.startsWith('local-')) {
        assert.equal(
          await bills.countDocuments({
            owner: user.id,
            $or: [{ receipt: id }, { 'payments.receipt': id }],
          }),
          0,
        );
        continue;
      }
      assert.equal(await stored(id), null, 'Binary still exists after removal');
      await call('get', '/house/receipts/' + id).expect(404);
    }
  };
  // Insert the previous release's persisted shape directly, without a revision or payment _ids.
  const legacy = async (owner = user.id) => {
    const { payment, ...bill } = marble;
    const value = {
      ...bill,
      owner,
      requestId: randomUUID(),
      receipt: await proof(owner),
      payments: [
        { ...payment, receipt: await proof(owner) },
        { ...upi, receipt: await proof(owner) },
      ],
      __v: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await bills.insertOne(value);
    return value;
  };
  const other = await legacy(admin.id);
  const protectedBill = await read(adminToken);
  const old = await legacy();
  const id = old._id.toString(),
    path = '/house/bills/' + id,
    pay = path + '/payments',
    attachment = path + '/receipt';
  const first = pay + '/' + cash.requestId,
    last = pay + '/' + upi.requestId;
  const reload = async () => (await read()).bills.find((b) => b._id === id);
  const rev = async () => ({ revision: (await reload()).revision ?? 0 });
  const current = await reload();
  assert.equal(current.revision, undefined);
  const fields = {
    description: 'Corrected work',
    date: upi.date,
    totalPaise: 12000000,
    vendor: 'Builder',
    dueDate: upi.date,
    reference: 'invoice',
    notes: 'corrected',
    allocations: [
      { area: 'land', detail: 'Stamp duty', type: 'fees', amountPaise: 2000000 },
      { area: 'water', detail: 'Borewell', type: 'labour', amountPaise: 10000000 },
    ],
  };
  const paymentFields = {
    date: upi.date,
    method: 'Bank',
    amountPaise: 1500000,
    reference: 'new proof',
  };
  const local = () => 'local-' + randomUUID().replaceAll('-', '') + '-' + 'b'.repeat(64) + '.jpg';
  const replace = (payload, receipt = local(), token) =>
    call('put', attachment, { ...payload, receipt }, token);
  await call('put', attachment)
    .field('payload', '{"revision":0}')
    .attach('receipt', pdf, 'proof.pdf')
    .expect(415);
  await call('get', '/house/receipts/' + old.receipt, undefined, adminToken).expect(404);
  const checkDenied = async (token, expected) => {
    for (const [method, url, body] of [
      ['put', path, fields],
      ['delete', path, {}],
      ['put', first, paymentFields],
      ['delete', last, {}],
      ['delete', pay, {}],
      ['delete', attachment, {}],
      ['delete', attachment, { paymentId: cash.requestId }],
    ])
      await call(method, url, { ...body, revision: 0 }, token).expect(expected);
    await replace({ revision: 0 }, local(), token).expect(expected);
    await replace({ revision: 0, paymentId: upi.requestId }, local(), token).expect(expected);
  };
  await checkDenied(adminToken, 404);
  await grants(false);
  await checkDenied(undefined, 403);
  await grants(true);
  assert.deepEqual(await reload(), current);
  await call('delete', path, {}).expect(400);
  await call('put', path, { ...fields, revision: 0, payments: [] }).expect(400);
  await call('put', path, { ...fields, revision: 0, receipt: other.receipt }).expect(400);
  await call('delete', attachment, { revision: 0, paymentId: randomUUID() }).expect(404);
  await call('delete', pay + '/' + randomUUID(), { revision: 0 }).expect(404);
  await replace({ revision: 0 }, '../invalid').expect(400);
  assert.deepEqual(await reload(), current);

  // A losing replacement must clean up its upload and leave the old, linked binary readable.
  const billModel = connection.model('HouseBill');
  const updateOne = billModel.updateOne;
  const filesBefore = await receipts.countDocuments();
  try {
    billModel.updateOne = async () => ({ matchedCount: 0 });
    await replace({ revision: 0 }).expect(409);
  } finally {
    billModel.updateOne = updateOne;
  }
  assert.deepEqual(await reload(), current);
  assert.equal(await receipts.countDocuments(), filesBefore);
  assert.deepEqual((await call('get', '/house/receipts/' + old.receipt).expect(200)).body, pdf);

  // Remove just the original bill receipt, preserving the parent and all payment proofs.
  await call('delete', attachment, { revision: 0 }).expect(200);
  await gone(old.receipt);
  const withoutFile = await reload();
  assert.equal(withoutFile.receipt, undefined);
  assert.deepEqual(withoutFile.payments, current.payments);
  assert.equal(withoutFile.totalPaise, current.totalPaise);
  for (const p of old.payments) assert(await stored(p.receipt));
  await call('delete', path, { revision: 0 }).expect(409);

  for (const invalid of [
    { totalPaise: 100 },
    { allocations: [] },
    { allocations: [{ ...fields.allocations[0], area: 'invalid' }] },
    { totalPaise: 9999999, allocations: [{ ...fields.allocations[0], amountPaise: 9999999 }] },
    { totalPaise: -1 },
    { date: '2026-02-30' },
  ])
    await call('put', path, { ...fields, ...invalid, ...(await rev()) }).expect(400);
  await call('put', path, { ...fields, ...(await rev()) }).expect(200);
  let saved = await reload();
  for (const [k, v] of Object.entries(fields)) assert.deepEqual(saved[k], v);
  assert.deepEqual(saved.payments, current.payments);
  const { vendor, notes, reference, dueDate, ...minimal } = fields;
  await call('put', path, { ...minimal, ...(await rev()) }).expect(200);
  saved = await reload();
  for (const key of ['vendor', 'notes', 'reference', 'dueDate']) assert(!Object.hasOwn(saved, key));
  for (const invalid of [
    { amountPaise: 0 },
    { amountPaise: -1 },
    { amountPaise: 2500001 },
    { method: 'invalid' },
    { requestId: randomUUID() },
  ])
    await call('put', first, { ...paymentFields, ...invalid, ...(await rev()) }).expect(400);
  await call('put', first, { ...paymentFields, ...(await rev()) }).expect(200);
  saved = await reload();
  assert.deepEqual(saved.payments[0], { ...current.payments[0], ...paymentFields });
  assert.deepEqual(saved.payments[1], current.payments[1]);
  await call('put', last, {
    ...paymentFields,
    method: 'Card',
    amountPaise: 10500000,
    ...(await rev()),
  }).expect(200);
  saved = await reload();
  assert.equal(
    saved.payments.reduce((a, p) => a + p.amountPaise, 0),
    saved.totalPaise,
  );
  assert.equal(saved.payments[1].method, 'Card');
  const nextProof = local();
  await replace({ paymentId: cash.requestId, ...(await rev()) }, nextProof).expect(200);
  await gone(old.payments[0].receipt);
  const proofId = (await reload()).payments[0].receipt;
  assert.equal(proofId, nextProof);
  await call('get', '/house/receipts/' + proofId).expect(404);
  await call('delete', attachment, { paymentId: cash.requestId, ...(await rev()) }).expect(200);
  await gone(proofId);
  assert.equal((await reload()).payments.length, 2);
  await replace(await rev()).expect(200);
  const before = (await reload()).receipt;
  const count = await receipts.countDocuments();
  // Both attempts use the same stale snapshot. Only the winner's file can survive.
  const revision = await rev();
  const results = await Promise.all([replace(revision), replace(revision, nextProof)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(await receipts.countDocuments(), count);
  const retained = (await reload()).receipt;
  assert.match(retained, /^local-/);
  await gone(before);

  await call('delete', last, await rev()).expect(200);
  await gone(old.payments[1].receipt);
  assert.equal((await reload()).payments.length, 1);
  await replace({ paymentId: cash.requestId, ...(await rev()) }).expect(200);
  const reattached = (await reload()).payments[0].receipt;
  const stale = await rev();
  const full = { ...upi, requestId: randomUUID(), amountPaise: 10500000, ...stale };
  await call('post', pay, full).expect(201);
  await call('post', pay, full).expect(201);
  await call('delete', pay, stale).expect(409);
  await call('post', pay, { ...full, requestId: randomUUID() }).expect(409);
  assert.equal((await reload()).payments.length, 2);
  await call('delete', pay, await rev()).expect(200);
  await gone(reattached);
  assert.deepEqual((await reload()).payments, []);
  assert.match(retained, /^local-/);
  await call('delete', path, await rev()).expect(200);
  await gone(retained);
  assert.equal(await reload(), undefined);

  // Cascade from a fully paid legacy bill. Its initial and later payment files are separate.
  const fullyPaid = await legacy();
  await call('delete', '/house/bills/' + fullyPaid._id, { revision: 0 }).expect(200);
  await gone(fullyPaid.receipt, ...fullyPaid.payments.map((p) => p.receipt));
  assert.equal(await bills.findOne({ _id: fullyPaid._id }), null);
  // Simulate storage failure after unlink. The next read retries only marked files.
  const interrupted = await legacy();
  const interruptedPath = '/house/bills/' + interrupted._id;
  const receiptModel = connection.model('HouseReceipt');
  const deleteOne = receiptModel.deleteOne;
  try {
    receiptModel.deleteOne = async () => {
      throw new Error('Synthetic storage outage');
    };
    await call('delete', interruptedPath + '/payments/' + cash.requestId, { revision: 0 }).expect(503);
    assert.equal((await stored(interrupted.payments[0].receipt)).pendingRemoval, true);
    await call('get', '/house/receipts/' + interrupted.payments[0].receipt).expect(404);
    assert.equal((await read()).cleanupPending, true);
  } finally {
    receiptModel.deleteOne = deleteOne;
  }
  const recovered = (await read()).bills.find((b) => b._id === interrupted._id.toString());
  assert.equal(recovered.payments.length, 1);
  assert.equal(recovered.payments[0].requestId, upi.requestId);
  await gone(interrupted.payments[0].receipt);
  assert(await stored(interrupted.payments[1].receipt));
  assert(await stored(interrupted.receipt));
  await call('delete', interruptedPath, { revision: 1 }).expect(200);
  await gone(interrupted.receipt, interrupted.payments[1].receipt);
  assert.deepEqual(await read(), previous);
  assert.deepEqual(await read(adminToken), protectedBill);
  for (const key of [other.receipt, ...other.payments.map((p) => p.receipt)]) assert(await stored(key));
  assert.equal(await receipts.countDocuments(), originalFiles + 3);
  console.log(
    'PASS legacy corrections, stale writes, receipt document deletion and replacement, paid/unpaid transitions and access controls',
  );
};
