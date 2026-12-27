import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { loadHouse } from './api';
import { BudgetEditor, Dashboard, StageEditor, Stages } from './Dashboard';
import { AddBill, LogPayment } from './Entry';
import { Detail, Expenses, Receipts, ReceiptView, Vendors } from './Ledger';
import type { Area, Bill, Overview } from './model';
import './house.css';

const tabs = ['Overview', 'Expenses', 'Stages', 'Vendors', 'Receipts'] as const;
type Tab = (typeof tabs)[number];
type Modal =
  | { kind: 'add' | 'budget' }
  | { kind: 'stage'; area: Area }
  | { kind: 'detail' | 'log'; id: string }
  | { kind: 'receipt'; id: string; back?: string };

export default function HousePage() {
  const [tab, setTab] = useState<Tab>('Overview');
  const [unpaid, setUnpaid] = useState(false);
  const [modal, setModal] = useState<Modal>();
  const [data, setData] = useState<Overview>();
  const [failure, setFailure] = useState('');
  const [version, setVersion] = useState(0);
  const [pendingDetail, setPendingDetail] = useState<string>();
  const [notice, setNotice] = useState('');
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    loadHouse(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setFailure('');
        if (pendingDetail) setModal({ kind: 'detail', id: pendingDetail });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailure('Could not refresh your project.');
      });
    return () => controller.abort();
  }, [version, pendingDetail]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  function changeTab(t: Tab, dueOnly = false) {
    setTab(t);
    setUnpaid(dueOnly);
    root.current?.closest('.house-scroll')?.scrollTo(0, 0);
  }
  const actions = {
    openBill: (b: Bill) => setModal({ kind: 'detail', id: b._id }),
    log: (b: Bill) => setModal({ kind: 'log', id: b._id }),
  };
  const edit = (area: Area) => setModal({ kind: 'stage', area });
  const close = () => setModal(undefined);
  function saved(id?: string) {
    close();
    setPendingDetail(id);
    setNotice(id ? 'Payment recorded' : modal?.kind === 'add' ? 'Expense saved' : 'Project updated');
    setVersion((n) => n + 1);
  }
  const bill = data?.bills.find((b) => modal && 'id' in modal && b._id === modal.id);
  return (
    <div className="house house-page" ref={root}>
      <header className="spread">
        <div>
          <h1>House construction</h1>
          <small>Separate from Needs and Wants</small>
        </div>
        <div className="add-house">
          <button disabled={!data} className="primary" onClick={() => setModal({ kind: 'add' })}>
            <Plus size={19} />
            Add expense
          </button>
        </div>
      </header>
      <nav aria-label="House construction">
        {tabs.map((t) => (
          <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => changeTab(t)}>
            {t}
          </button>
        ))}
      </nav>
      {notice && (
        <p className="toast" role="status">
          {notice}
        </p>
      )}
      {failure && (
        <p role="alert">
          {failure}{' '}
          <button className="link" onClick={() => setVersion((n) => n + 1)}>
            Retry
          </button>
        </p>
      )}
      {!data && !failure && <p>Loading project…</p>}
      {data && (
        <>
          {tab === 'Overview' && (
            <Dashboard
              {...data}
              {...actions}
              editBudget={() => setModal({ kind: 'budget' })}
              editStage={edit}
              more={(only) => changeTab('Expenses', only)}
            />
          )}
          {tab === 'Expenses' && <Expenses bills={data.bills} {...actions} unpaid={unpaid} />}
          {tab === 'Stages' && <Stages project={data.project} edit={edit} />}
          {tab === 'Vendors' && <Vendors bills={data.bills} {...actions} />}
          {tab === 'Receipts' && (
            <Receipts bills={data.bills} show={(id) => setModal({ kind: 'receipt', id })} />
          )}
          {modal?.kind === 'budget' && <BudgetEditor project={data.project} {...{ saved, close }} />}
          {modal?.kind === 'stage' && (
            <StageEditor project={data.project} initial={modal.area} {...{ saved, close }} />
          )}
          {modal?.kind === 'add' && (
            <AddBill
              stage={data.project.stage}
              vendors={[...new Set(data.bills.flatMap((b) => (b.vendor ? [b.vendor] : [])))]}
              {...{ saved, close }}
            />
          )}
          {modal?.kind === 'log' && bill && <LogPayment bill={bill} {...{ saved, close }} />}
          {modal?.kind === 'detail' && bill && (
            <Detail
              bill={bill}
              close={close}
              log={() => actions.log(bill)}
              show={(id) => setModal({ kind: 'receipt', id, back: bill._id })}
            />
          )}
          {modal?.kind === 'receipt' && (
            <ReceiptView
              id={modal.id}
              close={() => setModal(modal.back ? { kind: 'detail', id: modal.back } : undefined)}
            />
          )}
        </>
      )}
    </div>
  );
}
