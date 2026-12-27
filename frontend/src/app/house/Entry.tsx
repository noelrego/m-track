import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { AreaArt } from './Artwork';
import { Amount, CategoryFields, DateReceipt, Disclosure, PaymentFields, Sheet } from './Controls';
import {
  costs,
  due,
  label,
  money,
  parseAmount,
  paid,
  type Payment,
  suggest,
  today,
  type Area,
  type Bill,
  type Category,
} from './model';
import { changeBill, saveHouse, StaleBillError } from './api';

export type Actions = { close: () => void; saved: (id?: string, message?: string) => void };
type Line = Category & { amount: string };

// Local network previews on phones may lack the secure-context randomUUID API.
function requestIdForForm() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join(
    '-',
  );
}
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setStale(e instanceof StaleBillError);
      setError(e instanceof Error ? e.message : 'Unable to save. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return { busy, stale, error, run };
}
function usePayment(original?: Payment) {
  const [method, setMethod] = useState(original?.method ?? 'Cash');
  const [date, setDate] = useState(() => original?.date ?? today());
  const [file, setFile] = useState<File>();
  const [reference, setReference] = useState(original?.reference ?? '');
  const [requestId] = useState(requestIdForForm);
  const payment = (amountPaise: number) => ({
    amountPaise,
    method,
    date,
    reference: reference.trim(),
    requestId,
  });
  const fields = <PaymentFields {...{ method, setMethod }} />;
  const receipt = (payment = false) => <DateReceipt {...{ date, setDate, file, setFile, payment }} />;
  const ref = (
    <label>
      Payment reference
      <input
        value={reference}
        maxLength={120}
        placeholder="Transaction ID or cheque number"
        onChange={(e) => setReference(e.target.value)}
      />
    </label>
  );
  return { file, date, setDate, payment, fields, receipt, ref };
}

function EditDate({
  value,
  change,
  label,
}: {
  value: string;
  change: (value: string) => void;
  label: string;
}) {
  return (
    <label>
      {label}
      <input required type="date" value={value} onChange={(e) => change(e.target.value)} />
    </label>
  );
}

export function LogPayment({
  bill,
  original,
  close,
  saved,
}: Actions & { bill: Bill; original?: Payment }) {
  const maximum = due(bill) + (original?.amountPaise ?? 0);
  const [amount, setAmount] = useState(String((original?.amountPaise ?? maximum) / 100));
  const p = usePayment(original);
  const { run, ...state } = useSubmit();
  const left = maximum - parseAmount(amount);
  function submit() {
    run(async () => {
      if (!parseAmount(amount) || left < 0)
        throw new Error('Enter a positive amount up to ' + money(maximum) + '.');
      const path = bill._id + '/payments';
      const { requestId, ...fields } = p.payment(parseAmount(amount));
      const data = { ...fields, revision: bill.revision ?? 0 };
      if (original) await changeBill(path + '/' + original.requestId, 'PUT', data);
      else await saveHouse('bills/' + path, { ...data, requestId }, p.file);
      saved(bill._id, original ? 'Payment updated' : 'Payment recorded');
    });
  }
  return (
    <Sheet
      title={original ? 'Edit payment' : 'Log payment'}
      action={original ? 'Save changes' : 'Save payment'}
      {...{ close, submit, ...state }}
    >
      <div>
        <h3>{bill.description}</h3>
        <small>
          {original
            ? 'Other payments stay unchanged. Manage receipts in bill details. New files stay in this browser.'
            : money(due(bill)) + ' due · Only record money you’ve already paid. No money will be sent.'}
        </small>
      </div>
      <div className="segment pay-choice">
        <button
          type="button"
          aria-pressed={left === 0}
          onClick={() => setAmount(String(maximum / 100))}
        >
          Paid in full
        </button>
        <button
          type="button"
          aria-pressed={left > 0}
          onClick={() => {
            if (left <= 0) setAmount('');
          }}
        >
          Part paid
        </button>
      </div>
      <Amount label="Amount paid" value={amount} change={setAmount} />
      {p.fields}
      {original ? <EditDate value={p.date} change={p.setDate} label="Payment date" /> : p.receipt(true)}
      {p.ref}
      <div className="balance spread" aria-live="polite">
        Balance after payment <strong>{left < 0 ? 'Too much' : money(left)}</strong>
      </div>
    </Sheet>
  );
}

const electricity: [string, string, Category][] = [
  [
    'Site power',
    'Temporary supply during construction',
    { area: 'site', detail: 'Temporary power', type: 'fees' },
  ],
  [
    'Electrical work',
    'Wiring, switches or an electrician',
    { area: 'electrical', detail: 'Internal wiring', type: 'materials' },
  ],
  [
    'Utility connections',
    'Permanent supply or a new meter',
    { area: 'utilities', detail: 'Electricity meter', type: 'fees' },
  ],
];
const modes = ['Paid in full', 'Part paid', 'Unpaid'] as const;
export function BillEditor({
  bill,
  stage,
  vendors,
  close,
  saved,
}: Actions & { bill?: Bill; stage?: Area; vendors: string[] }) {
  const [description, setDescription] = useState(bill?.description ?? '');
  const [date, setDate] = useState(bill?.date ?? today());
  const [total, setTotal] = useState(bill ? String(bill.totalPaise / 100) : '');
  const [part, setPart] = useState('');
  const [mode, setMode] = useState<(typeof modes)[number]>('Paid in full');
  const [vendor, setVendor] = useState(bill?.vendor ?? '');
  const [dueDate, setDueDate] = useState(bill?.dueDate ?? '');
  const [notes, setNotes] = useState(bill?.notes ?? '');
  const [reference, setReference] = useState(bill?.reference ?? '');
  const [lines, setLines] = useState<Line[]>(
    () =>
      bill?.allocations.map(({ amountPaise, ...category }) => ({
        ...category,
        amount: String(amountPaise / 100),
      })) ?? [],
  );
  const [paymentDate, setPaymentDate] = useState<string>();
  const [proof, setProof] = useState<File>();
  const [editing, setEditing] = useState(!!bill);
  const [requestId] = useState(requestIdForForm);
  const p = usePayment();
  const { run, ...state } = useSubmit();
  const totalPaise = parseAmount(total);
  const amount = bill
    ? paid(bill)
    : mode === 'Paid in full'
      ? totalPaise
      : mode === 'Part paid'
        ? parseAmount(part)
        : 0;
  const rows = lines.length ? lines : [{ ...suggest(description, stage), amount: '' }];
  const first = rows[0];
  const split = rows.length > 1;
  const allocations = rows.map(({ amount, ...category }) => ({
    ...category,
    amountPaise: split ? parseAmount(amount) : totalPaise,
  }));
  const remaining = totalPaise - allocations.reduce((s, l) => s + l.amountPaise, 0);
  function update(index: number, change: Partial<Line>) {
    setLines(rows.map((line, i) => (i === index ? { ...line, ...change } : line)));
  }
  function addLine() {
    setEditing(true);
    setLines([
      ...rows,
      {
        ...first,
        type: first.type === 'materials' ? 'labour' : 'materials',
        amount: split && remaining > 0 ? String(remaining / 100) : '',
      },
    ]);
  }
  function submit() {
    run(async () => {
      if (!description.trim()) throw new Error('Describe what you bought.');
      if (!totalPaise) throw new Error('Enter a positive bill total with up to two decimal places.');
      if (remaining || allocations.some((a) => !a.amountPaise))
        throw new Error('Enter positive split amounts that add up to the bill total.');
      const fields = {
        description: description.trim(),
        totalPaise,
        allocations,
        date: bill ? date : p.date,
        vendor: vendor.trim(),
        reference: reference.trim(),
        notes: notes.trim(),
        dueDate: dueDate || undefined,
      };
      if (bill) {
        if (amount > totalPaise)
          throw new Error('Total is below payments already recorded. Correct the payments first.');
        await changeBill(bill._id, 'PUT', { ...fields, revision: bill.revision ?? 0 });
        saved(bill._id, 'Bill updated');
        return;
      }
      if (mode === 'Part paid' && (!amount || amount >= totalPaise))
        throw new Error('Part payment must be above zero and below the bill total.');
      await saveHouse(
        'bills',
        {
          ...fields,
          requestId,
          payment: amount ? { ...p.payment(amount), date: paymentDate ?? p.date } : undefined,
        },
        p.file,
        amount ? proof : undefined,
      );
      saved();
    });
  }
  return (
    <Sheet
      title={bill ? 'Edit bill' : 'Add expense'}
      action={bill ? 'Save changes' : 'Save expense'}
      {...{ close, submit, ...state }}
    >
      <label>
        What did you buy?
        <input
          required
          maxLength={150}
          value={description}
          placeholder="e.g. Flooring marble or borewell drilling"
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      {/electri|power|meter/i.test(description) && !split && (
        <div className="guidance">
          <strong>Which electricity cost?</strong>
          {electricity.map(([name, help, c]) => (
            <button
              key={name}
              type="button"
              aria-pressed={first.area === c.area}
              onClick={() => update(0, c)}
            >
              <AreaArt area={c.area} />
              <span>
                {name}
                <small>{help}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      {!editing ? (
        <button type="button" className="suggestion" onClick={() => setEditing(true)}>
          <AreaArt area={first.area} />
          <span>
            {label(first)}
            <small>
              {costs[first.type]}
              {description && !lines.length && ' · Suggested'}
            </small>
          </span>
          <Pencil size={17} />
        </button>
      ) : (
        rows.map((row, i) => (
          <div key={i} className="subcard stack compact">
            {split && (
              <div className="spread">
                <strong>Part {i + 1}</strong>
                <button
                  type="button"
                  className="icon"
                  aria-label={'Remove part ' + (i + 1)}
                  onClick={() => setLines(rows.filter((_, n) => n !== i))}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            )}
            <CategoryFields category={row} update={(c) => update(i, c)} />
            {split && (
              <Amount
                label={'Part ' + (i + 1) + ' amount'}
                value={row.amount}
                change={(amount) => update(i, { amount })}
              />
            )}
            {split && remaining > 0 && !row.amount && (
              <button
                type="button"
                className="link"
                onClick={() => update(i, { amount: String(remaining / 100) })}
              >
                Use remaining {money(remaining)}
              </button>
            )}
            {!split && (
              <button type="button" className="link" onClick={() => setEditing(false)}>
                Done
              </button>
            )}
          </div>
        ))
      )}
      {first.detail === 'Borewell' && (
        <small>
          Use Fees &amp; services for drilling. Split out casing pipes, pump materials or labour if
          billed together.
        </small>
      )}
      <div className="spread split-link">
        <button type="button" className="link" disabled={rows.length >= 30} onClick={addLine}>
          <Plus size={15} />
          {split ? 'Add another part' : 'Split bill across categories'}
        </button>
        {split && (
          <small>
            {money(Math.abs(remaining))} {remaining < 0 ? 'over' : 'unallocated'}
          </small>
        )}
      </div>
      <div className="subcard stack compact">
        <Amount label="Bill total" value={total} change={setTotal} />
        {!bill && (
          <div className="segment">
            {modes.map((m) => (
              <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
                {m}
              </button>
            ))}
          </div>
        )}
        {!bill && mode === 'Part paid' ? (
          <Amount label="Paid so far" value={part} change={setPart} />
        ) : (
          <div className="spread">
            <span>Paid so far</span>
            <b>{money(amount)}</b>
          </div>
        )}
        <div className="balance spread" aria-live="polite">
          Balance due <strong>{amount > totalPaise ? 'Too much' : money(totalPaise - amount)}</strong>
        </div>
        {bill ? (
          <small>
            Payments and receipts stay unchanged. Manage them in bill details. New files stay in this
            browser.
          </small>
        ) : (
          mode !== 'Unpaid' && p.fields
        )}
      </div>
      {bill ? <EditDate value={date} change={setDate} label="Bill date" /> : p.receipt()}
      <Disclosure initiallyOpen={!!bill} title="Vendor, due date, references & notes">
        <label>
          Vendor
          <input
            list="house-vendors"
            maxLength={100}
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
          />
        </label>
        <datalist id="house-vendors">
          {vendors.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </datalist>
        <label>
          Due date
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <label>
          Bill reference
          <input value={reference} maxLength={120} onChange={(e) => setReference(e.target.value)} />
        </label>
        {!bill && mode !== 'Unpaid' && (
          <>
            {p.ref}
            <DateReceipt
              payment
              date={paymentDate ?? p.date}
              setDate={setPaymentDate}
              file={proof}
              setFile={setProof}
            />
          </>
        )}
        <label>
          Notes
          <textarea maxLength={1500} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </Disclosure>
    </Sheet>
  );
}
