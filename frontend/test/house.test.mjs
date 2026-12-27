import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Exercise the same pure TypeScript helpers the dashboard uses, also on Node 20.
const source = readFileSync(new URL('../src/app/house/model.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
});
const { suggest, label, parseAmount, money, totals, status, due } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
);

test('Borewell belongs to construction under Water supply', () => {
  for (const name of ['Borewell', 'bore well', 'Borewell drilling', 'Bore-well contractor']) {
    const category = suggest(name);
    assert.equal(label(category), 'Water supply › Borewell');
    assert.equal(category.type, 'fees');
  }
  assert.equal(suggest('Borewell casing pipes').type, 'materials');
  assert.equal(suggest('Borewell pump').type, 'materials');
  assert.equal(suggest('borewell labour').type, 'labour');
  assert.equal(suggest('temporary electricity').area, 'site');
  assert.equal(suggest('internal wiring').area, 'electrical');
  assert.equal(suggest('permanent electricity meter').area, 'utilities');
});

test('Marble stays a single bill across two dated payments', () => {
  const category = suggest('Flooring marble');
  assert.equal(label(category), 'Finishes › Flooring');
  assert.equal(category.type, 'materials');
  const totalPaise = parseAmount('1,00,000');
  const bill = { totalPaise, allocations: [{ ...category, amountPaise: totalPaise }], payments: [] };
  assert.equal(status(bill), 'Unpaid');
  bill.payments.push({ amountPaise: parseAmount('5000'), method: 'Cash', date: '2026-09-01' });
  assert.equal(money(due(bill)), '₹95,000');
  assert.equal(status(bill), 'Part paid');
  const budget = parseAmount('40,00,000');
  assert.equal(money(budget - totals([bill]).total), '₹39,00,000');
  bill.payments.push({ amountPaise: parseAmount('95000'), method: 'UPI', date: '2026-09-02' });
  assert.equal(status(bill), 'Paid');
  assert.equal(totals([bill]).paid, 10000000);
  assert.equal(totals([bill]).due, 0);
  assert.equal(money(budget - totals([bill]).total), '₹39,00,000');
});

test('Only land and documents are excluded from the construction rollup', () => {
  const report = totals([
    {
      totalPaise: 12345,
      payments: [{ amountPaise: 123 }],
      allocations: [
        { area: 'land', type: 'fees', amountPaise: 3000 },
        { area: 'water', type: 'fees', amountPaise: 5000 },
        { area: 'water', type: 'materials', amountPaise: 4345 },
      ],
    },
  ]);
  assert.equal(report.byArea.water, 9345);
  assert.equal(report.byType.fees, 8000);
  assert.equal(report.construction, 9345);
  assert.equal(report.total, 12345);
  assert.equal(money(report.due), '₹122.22');
  for (const bad of ['-10', '1.234', '0', '1e4', '1,2', '1,000,00']) assert.equal(parseAmount(bad), 0);
});

test('Corrected splits, payments and deletions recalculate project and vendor balances', () => {
  const bill = {
    vendor: 'Contractor',
    totalPaise: 12000000,
    allocations: [
      { area: 'land', type: 'fees', amountPaise: 2000000 },
      { area: 'water', type: 'labour', amountPaise: 10000000 },
    ],
    payments: [{ amountPaise: 1500000 }, { amountPaise: 10500000 }],
  };
  const other = {
    vendor: 'Store',
    totalPaise: 9000,
    allocations: [{ area: 'finishes', type: 'materials', amountPaise: 9000 }],
    payments: [],
  };
  const report = () => totals([bill, other]);
  assert.equal(report().total, 12009000);
  assert.equal(report().construction, 10009000);
  assert.equal(report().byArea.water, 10000000);
  assert.equal(report().byType.labour, 10000000);
  assert.equal(status(bill), 'Paid');
  bill.payments[1].amountPaise = 10000000;
  assert.equal(status(bill), 'Part paid');
  assert.equal(report().due, 509000);
  bill.payments.shift();
  assert.equal(totals([bill]).due, 2000000);
  bill.payments = [];
  assert.equal(status(bill), 'Unpaid');
  assert.equal(report().paid, 0);
  assert.equal(report().due, 12009000);
  const afterDeletion = totals([other]);
  assert.equal(afterDeletion.total, 9000);
  assert.equal(afterDeletion.byArea.water, 0);
  assert.equal(afterDeletion.due, 9000);
});
