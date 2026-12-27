import { LOCAL_STORAGE_KEYS } from '../../common';
import { useAuthStore } from '../store/auth.store';
import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { loadHouse } from './api';
import { BudgetEditor, Dashboard, StageEditor, Stages } from './Dashboard';
import { BillEditor, LogPayment } from './Entry';
import { BillDetails } from './BillDetails';
import { Expenses, Receipts, Vendors } from './Ledger';
import type { Area, Bill, Overview } from './model';
import './house.css';

const tabs = ['Overview', 'Expenses', 'Stages', 'Vendors', 'Receipts'] as const;
type Tab = (typeof tabs)[number];
type Modal =
  | { kind: 'add' | 'budget' }
  | { kind: 'stage'; area: Area }
  | { kind: 'detail' | 'log'; id: string; receipt?: string };

export default function HousePage() {
  const owner = useAuthStore((state) => state.user?.id);
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (!event.key || event.key === LOCAL_STORAGE_KEYS.AUTH_TOKEN) window.location.reload();
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);
  return owner ? <ProjectPage key={owner} /> : null;
}

function ProjectPage() {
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
        setFailure(result.cleanupPending ? 'Some receipt files still need cleanup.' : '');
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
  function saved(id?: string, message?: string) {
    close();
    setPendingDetail(id);
    setNotice(message ?? (modal?.kind === 'add' ? 'Expense saved' : 'Project updated'));
    setVersion((n) => n + 1);
  }
  const bill = data?.bills.find((b) => modal && 'id' in modal && b._id === modal.id);
  const vendors = [...new Set(data?.bills.flatMap((b) => (b.vendor ? [b.vendor] : [])))];
  return (
    <div className="house house-page" ref={root}>
      <header className="spread">
        <div>
          <h1>House construction</h1>
        </div>
        <div className="add-house">
          <button
            disabled={!data}
            className="soft-btn"
            aria-label="Add house bill"
            onClick={() => setModal({ kind: 'add' })}
          >
            <Plus size={19} />
            Bill
          </button>
        </div>
      </header>
      <nav aria-label="House construction">
        {tabs.map((t) => (
          <button
            key={t}
            aria-current={t === tab ? 'page' : undefined}
            onClick={() => changeTab(t)}
          >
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
            <Receipts
              bills={data.bills}
              show={(receipt) => {
                const target = data.bills.find(
                  (b) => b.receipt === receipt || b.payments.some((p) => p.receipt === receipt),
                );
                if (target) setModal({ kind: 'detail', id: target._id, receipt });
              }}
            />
          )}
          {modal?.kind === 'budget' && (
            <BudgetEditor project={data.project} {...{ saved, close }} />
          )}
          {modal?.kind === 'stage' && (
            <StageEditor project={data.project} initial={modal.area} {...{ saved, close }} />
          )}
          {modal?.kind === 'add' && (
            <BillEditor stage={data.project.stage} vendors={vendors} {...{ saved, close }} />
          )}
          {modal?.kind === 'log' && bill && <LogPayment bill={bill} {...{ saved, close }} />}
          {modal?.kind === 'detail' && bill && (
            <BillDetails {...{ bill, close, saved, vendors }} initialReceipt={modal.receipt} />
          )}
        </>
      )}
    </div>
  );
}
