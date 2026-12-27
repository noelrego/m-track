import { Download, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchReceipt } from './api';
import { AreaArt } from './Artwork';
import { Disclosure, Sheet } from './Controls';
import { costs, due, label, money, paid, shortDate, status, today, totals, type Bill } from './model';

export type LedgerActions = { openBill: (bill: Bill) => void; log: (bill: Bill) => void };
export function BillList({
  bills,
  openBill,
  log,
  outstanding = false,
}: LedgerActions & { bills: Bill[]; outstanding?: boolean }) {
  if (!bills.length)
    return (
      <p className="empty">
        {outstanding
          ? 'No bills to pay. Any unpaid balance will appear here.'
          : 'No expenses here yet.'}
      </p>
    );
  return (
    <div className="bill-list">
      {bills.map((b) => {
        const area = b.allocations[0].area;
        return (
          <div className="bill-row" key={b._id}>
            <button className="bill-info" onClick={() => openBill(b)}>
              <AreaArt area={area} />
              <span>
                <b>{b.description}</b>
                <small>
                  {outstanding
                    ? money(due(b)) + ' due'
                    : shortDate(b.date) + ' · ' + (b.vendor || label(b.allocations[0]))}
                </small>
                {outstanding && b.dueDate && (
                  <small className={b.dueDate < today() ? 'late' : ''}>By {shortDate(b.dueDate)}</small>
                )}
              </span>
              {!outstanding && (
                <span className="bill-price">
                  {money(b.totalPaise)}
                  <small className={'status ' + (due(b) ? 'waiting' : '')}>{status(b)}</small>
                </span>
              )}
            </button>
            {outstanding && (
              <button className="outline" onClick={() => log(b)}>
                Log payment
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Expenses({
  bills,
  unpaid,
  ...actions
}: LedgerActions & { bills: Bill[]; unpaid: boolean }) {
  const [filter, setFilter] = useState(unpaid ? 'To pay' : 'All');
  const [search, setSearch] = useState('');
  const filtered = bills.filter(
    (b) =>
      (filter === 'All' || (filter === 'To pay' ? due(b) : !due(b))) &&
      [
        b.description,
        b.vendor,
        b.reference,
        ...b.allocations.map((a) => label(a) + ' ' + costs[a.type]),
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <section className="panel stack">
      <h2>House expenses</h2>
      <input
        type="search"
        aria-label="Search expenses"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Find a bill, vendor or work area"
      />
      <div className="segment">
        {['All', 'To pay', 'Paid'].map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>
      <BillList bills={filtered} {...actions} outstanding={filter === 'To pay'} />
    </section>
  );
}

export function Vendors({ bills, ...actions }: LedgerActions & { bills: Bill[] }) {
  const groups = new Map<string, Bill[]>();
  for (const b of bills) {
    const name = b.vendor?.toLocaleLowerCase() ?? '';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(b);
  }
  return (
    <section className="panel stack">
      <h2>Vendors</h2>
      {!bills.length && (
        <p className="empty">
          Add a vendor to a bill to see their total and outstanding payments here.
        </p>
      )}
      {Array.from(groups, ([key, items]) => {
        const t = totals(items);
        return (
          <Disclosure
            key={key}
            title={
              (items[0].vendor || 'No vendor recorded') +
              ' · ' +
              money(t.total) +
              ' billed · ' +
              money(t.due) +
              ' due'
            }
          >
            <BillList bills={items} {...actions} />
          </Disclosure>
        );
      })}
    </section>
  );
}

type Receipt = { id: string; name: string; date: string; amount: number };
function receipts(b: Bill): Receipt[] {
  const files: Receipt[] = [];
  if (b.receipt) files.push({ id: b.receipt, name: b.description, date: b.date, amount: b.totalPaise });
  for (const p of b.payments)
    if (p.receipt)
      files.push({
        id: p.receipt,
        name: b.description + ' · ' + p.method,
        date: p.date,
        amount: p.amountPaise,
      });
  return files;
}
export function Receipts({ bills, show }: { bills: Bill[]; show: (id: string) => void }) {
  const files = bills.flatMap(receipts).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="panel">
      <h2>Receipts</h2>
      {!files.length && (
        <p className="empty">Attach a photo or PDF to a bill or payment. You’ll find it here.</p>
      )}
      {files.map((f) => (
        <button key={f.id} className="bill-info" onClick={() => show(f.id)}>
          <FileText size={22} />
          <span>
            {f.name}
            <small>
              {shortDate(f.date)} · {money(f.amount)}
            </small>
          </span>
          <span className="link">View</span>
        </button>
      ))}
    </section>
  );
}

export function ReceiptView({ id, close }: { id: string; close: () => void }) {
  const [file, setFile] = useState<{ url: string; ext: string }>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true,
      url = '';
    fetchReceipt(id)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setFile({ url, ext: blob.type.split('/')[1] });
      })
      .catch(() => {
        if (active) setError('Unable to open this receipt.');
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return (
    <Sheet title="Receipt" close={close} error={error}>
      {file ? (
        <>
          <a className="link" href={file.url} download={'receipt.' + file.ext}>
            <Download size={16} />
            Download receipt
          </a>
          {file.ext === 'pdf' ? (
            <iframe title="Receipt PDF" src={file.url} className="h-[55dvh] w-full" />
          ) : (
            <img alt="House receipt" src={file.url} />
          )}
        </>
      ) : (
        !error && 'Loading…'
      )}
    </Sheet>
  );
}

export function Detail({
  bill: b,
  close,
  log,
  show,
}: {
  bill: Bill;
  close: () => void;
  log: () => void;
  show: (id: string) => void;
}) {
  return (
    <Sheet title="Bill details" close={close} action={due(b) ? 'Log payment' : undefined} submit={log}>
      <div>
        <h2>{b.description}</h2>
        <small>{[b.vendor, shortDate(b.date), b.reference].filter(Boolean).join(' · ')}</small>
      </div>
      <div className="subcard stack">
        <div className="spread">
          Bill total <strong>{money(b.totalPaise)}</strong>
        </div>
        <div className="spread">
          Paid so far <b>{money(paid(b))}</b>
        </div>
        <div className="balance spread">
          {due(b) ? 'Balance due' : 'Paid in full'} <strong>{money(due(b))}</strong>
        </div>
        {!!due(b) && b.dueDate && <small>Due by {shortDate(b.dueDate)}</small>}
        {b.receipt && (
          <button type="button" className="link" onClick={() => show(b.receipt!)}>
            View bill receipt
          </button>
        )}
      </div>
      {b.allocations.map((a, i) => (
        <div className="spread" key={i}>
          <AreaArt area={a.area} />
          <span className="grow">
            {label(a)}
            <small>{costs[a.type]}</small>
          </span>
          <b>{money(a.amountPaise)}</b>
        </div>
      ))}
      {b.notes && <p className="whitespace-pre-wrap">{b.notes}</p>}
      <h3>Payment history</h3>
      {!b.payments.length && <small>No payments recorded.</small>}
      {[...b.payments]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((p) => (
          <div className="spread" key={p.requestId}>
            <span>
              {p.method} · {shortDate(p.date)}
              <small>{p.reference}</small>
              {p.receipt && (
                <button type="button" className="link" onClick={() => show(p.receipt!)}>
                  View payment receipt
                </button>
              )}
            </span>
            <b>{money(p.amountPaise)}</b>
          </div>
        ))}
    </Sheet>
  );
}
