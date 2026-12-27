import { acceptReceipt, account, available, isLocal, storageHelp } from './localReceipts';
import { FileText, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { changeBill } from './api';
import { AreaArt } from './Artwork';
import { Sheet } from './Controls';
import { BillEditor, LogPayment, useSubmit, type Actions } from './Entry';
import { ReceiptView } from './Ledger';
import { costs, due, label, money, paid, shortDate, type Bill, type Payment } from './model';

type Change =
  | { kind: 'deleteBill' | 'clear' }
  | { kind: 'deletePayment'; payment: Payment }
  | { kind: 'attachment'; payment?: Payment; file?: File };
type Screen =
  | { kind: 'edit' }
  | { kind: 'payment'; payment?: Payment }
  | { kind: 'view'; id: string }
  | { kind: 'confirm'; change: Change };

function count(n: number, noun: string) {
  return n + ' ' + noun + (n === 1 ? '' : 's');
}

function describeChange(b: Bill, change: Change) {
  const proofs = b.payments.filter((p) => p.receipt).length;
  const payments = count(b.payments.length, 'payment') + ' totalling ' + money(paid(b));
  switch (change.kind) {
    case 'deleteBill':
      return {
        title: 'Delete bill',
        message: 'Bill deleted',
        path: b._id,
        text:
          'Permanently delete this ' +
          money(b.totalPaise) +
          ' bill, ' +
          payments +
          ' and ' +
          count(proofs + Number(!!b.receipt), 'receipt') +
          '? This cannot be undone.',
      };
    case 'clear':
      return {
        title: 'Clear all payments',
        message: 'Bill returned to unpaid',
        path: b._id + '/payments',
        text:
          'Permanently delete ' +
          payments +
          ' and ' +
          count(proofs, 'payment receipt') +
          ' from this bill only? The bill and its own receipt stay. The full ' +
          money(b.totalPaise) +
          ' will be due.',
      };
    case 'deletePayment':
      return {
        title: 'Delete payment',
        message: 'Payment deleted',
        path: b._id + '/payments/' + change.payment.requestId,
        text:
          'Permanently delete this payment' +
          (change.payment.receipt ? ' and its receipt' : '') +
          '? The balance due will be ' +
          money(due(b) + change.payment.amountPaise) +
          '.',
      };
    case 'attachment': {
      const exists = !!(change.payment ?? b).receipt;
      return {
        title: change.file ? (exists ? 'Replace receipt' : 'Add receipt') : 'Remove receipt',
        message: change.file ? 'Receipt saved' : 'Receipt removed',
        path: b._id + '/receipt',
        text:
          (exists
            ? 'Remove the ' +
              (change.payment ? 'payment' : 'bill') +
              ' receipt' +
              (change.file ? ' and replace it with ' + change.file.name : '') +
              '?'
            : 'Attach ' + change.file?.name + '?') + ' The bill and payments stay unchanged.',
      };
    }
  }
}

function Confirm({ bill, change, close, saved }: Actions & { bill: Bill; change: Change }) {
  const { run, ...state } = useSubmit();
  const { title, message, path, text } = describeChange(bill, change);
  const payment = 'payment' in change ? change.payment : undefined;
  const file = change.kind === 'attachment' ? change.file : undefined;
  const targets =
    change.kind === 'deleteBill'
      ? [bill, ...bill.payments]
      : change.kind === 'clear'
        ? bill.payments
        : [payment ?? bill];
  const retire = targets.flatMap((target) => (target.receipt ? [target.receipt] : []));
  const legacy = retire.some((id) => !isLocal(id));
  function submit() {
    run(async () => {
      await changeBill(
        path,
        file ? 'PUT' : 'DELETE',
        {
          revision: bill.revision ?? 0,
          paymentId: change.kind === 'attachment' ? payment?.requestId : undefined,
        },
        file,
        retire,
      );
      saved(change.kind === 'deleteBill' ? undefined : bill._id, message);
    });
  }
  return (
    <Sheet title={title} {...{ close, ...state }}>
      <div>
        <h3>{bill.description}</h3>
        <small>{[bill.vendor, shortDate(bill.date), bill.reference].filter(Boolean).join(' · ')}</small>
      </div>
      {payment && (
        <strong>
          {money(payment.amountPaise)} · {payment.method} · {shortDate(payment.date)}{' '}
          {payment.reference}
        </strong>
      )}
      <p>{text}</p>
      {legacy && (
        <p className="late">
          This permanently removes the server copy. Download it first if you need a backup.
        </p>
      )}
      {retire.some(isLocal) && (
        <small>
          Removes the link and this browser’s copy. Other device copies and ZIP backups are unaffected.
        </small>
      )}
      {file && <small>{storageHelp}</small>}
      <div className="confirm-actions">
        <button type="button" className="bill-action" disabled={state.busy} onClick={close}>
          Cancel
        </button>
        {!state.stale && (
          <button
            type="button"
            className={title === 'Add receipt' ? 'primary' : 'primary destructive'}
            disabled={state.busy}
            onClick={submit}
          >
            {state.busy ? 'Saving…' : title}
          </button>
        )}
      </div>
    </Sheet>
  );
}

type ReceiptProps = {
  bill: Bill;
  payment?: Payment;
  view?: (id: string) => void;
  confirm: (change: Change) => void;
};
function ReceiptActions({ bill, payment, view, confirm }: ReceiptProps) {
  const id = (payment ?? bill).receipt;
  const kind = payment ? 'Payment receipt' : 'Bill receipt';
  const [present, setPresent] = useState<boolean>();
  useEffect(() => {
    if (!id || !isLocal(id) || !view) return;
    let active = true;
    available(account(), id)
      .then((ok) => {
        if (active) setPresent(ok);
      })
      .catch(() => {
        if (active) setPresent(false);
      });
    return () => {
      active = false;
    };
  }, [id, !!view]);
  return (
    <div className="receipt-actions" role="group" aria-label={kind}>
      <span>
        <FileText size={16} aria-hidden="true" />
        {kind}
      </span>
      <small>
        {id && !isLocal(id)
          ? 'Stored on server · Replacements stay on this device'
          : id
            ? present === false
              ? 'Unavailable on this device · Restore a ZIP or replace'
              : present
                ? 'Saved in this browser'
                : 'Device storage'
            : 'New files stay on this device'}
      </small>
      <div className="record-actions">
        {id && view && (
          <button type="button" onClick={() => view(id)}>
            View
          </button>
        )}
        <label className="attach">
          {id ? 'Replace' : 'Add receipt'}
          <input
            type="file"
            aria-label={(id ? 'Replace ' : 'Add ') + kind.toLowerCase()}
            accept={acceptReceipt}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) confirm({ kind: 'attachment', payment, file });
            }}
          />
        </label>
        {id && (
          <button
            type="button"
            className="danger-text"
            onClick={() => confirm({ kind: 'attachment', payment })}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

export function BillDetails({
  bill: b,
  initialReceipt,
  vendors,
  close,
  saved,
}: Actions & { bill: Bill; vendors: string[]; initialReceipt?: string }) {
  const [screen, setScreen] = useState<Screen | undefined>(
    initialReceipt ? { kind: 'view', id: initialReceipt } : undefined,
  );
  const back = () => setScreen(undefined);
  const view = (id: string) => setScreen({ kind: 'view', id });
  const confirm = (change: Change) => setScreen({ kind: 'confirm', change });
  const log = () => setScreen({ kind: 'payment' });
  const actions = { bill: b, close: back, saved };
  if (screen?.kind === 'edit') return <BillEditor {...actions} vendors={vendors} />;
  if (screen?.kind === 'payment') return <LogPayment {...actions} original={screen.payment} />;
  if (screen?.kind === 'confirm') return <Confirm {...actions} change={screen.change} />;
  if (screen?.kind === 'view') {
    const payment = b.payments.find((p) => p.receipt === screen.id);
    return (
      <ReceiptView id={screen.id} close={initialReceipt ? close : back}>
        <div>
          <h3>{b.description}</h3>
          <small>
            {payment
              ? money(payment.amountPaise) + ' · ' + payment.method + ' · ' + shortDate(payment.date)
              : money(b.totalPaise) + ' · ' + shortDate(b.date)}
          </small>
        </div>
        <ReceiptActions bill={b} payment={payment} confirm={confirm} />
        <button type="button" className="link" onClick={back}>
          Bill details
        </button>
      </ReceiptView>
    );
  }
  return (
    <Sheet title="Bill details" close={close} action={due(b) ? 'Log payment' : undefined} submit={log}>
      <div>
        <h2>{b.description}</h2>
        <small>{[b.vendor, shortDate(b.date), b.reference].filter(Boolean).join(' · ')}</small>
      </div>
      <div className="record-actions">
        <button type="button" onClick={() => setScreen({ kind: 'edit' })}>
          <Pencil size={15} />
          Edit bill
        </button>
        <button type="button" className="danger-text" onClick={() => confirm({ kind: 'deleteBill' })}>
          <Trash2 size={15} />
          Delete bill
        </button>
      </div>
      <div className="subcard stack compact">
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
        <ReceiptActions {...{ bill: b, view, confirm }} />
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
      <h3>Payment history ({b.payments.length})</h3>
      {!b.payments.length && <small>No payments recorded.</small>}
      {[...b.payments]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((p) => (
          <section
            className="subcard stack compact"
            key={p.requestId}
            aria-label={p.method + ' ' + money(p.amountPaise) + ' on ' + shortDate(p.date)}
          >
            <div className="spread">
              <span>
                {p.method} · {shortDate(p.date)}
                <small>{p.reference}</small>
              </span>
              <b>{money(p.amountPaise)}</b>
            </div>
            <div className="record-actions">
              <button type="button" onClick={() => setScreen({ kind: 'payment', payment: p })}>
                Edit payment
              </button>
              <button
                type="button"
                className="danger-text"
                onClick={() => confirm({ kind: 'deletePayment', payment: p })}
              >
                Delete payment
              </button>
            </div>
            <ReceiptActions bill={b} payment={p} {...{ view, confirm }} />
          </section>
        ))}
      {!!b.payments.length && (
        <button
          type="button"
          className="link danger-text clear-payments"
          onClick={() => confirm({ kind: 'clear' })}
        >
          Clear all payments · Return to unpaid
        </button>
      )}
    </Sheet>
  );
}
