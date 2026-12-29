import { CountUp } from '../../shared/components/CountUp';
import { ChevronRight, Pencil } from 'lucide-react';
import { useState } from 'react';
import { saveHouse } from './api';
import { AreaArt } from './Artwork';
import { Art } from '../../shared/components/Visuals';
import { Amount, AreaSelect, Sheet } from './Controls';
import { useSubmit, type Actions } from './Entry';
import { BillList, type LedgerActions } from './Ledger';
import {
  areaKeys,
  areas,
  costKeys,
  costs,
  due,
  money,
  parseAmount,
  totals,
  type Area,
  type Overview,
  type Project,
} from './model';

export function BudgetEditor({ project, close, saved }: Actions & { project: Project }) {
  const [value, setValue] = useState(project.budgetPaise ? String(project.budgetPaise / 100) : '');
  const { run, ...state } = useSubmit();
  function submit() {
    run(async () => {
      const budgetPaise = parseAmount(value);
      if (!budgetPaise) throw new Error('Enter a positive budget in rupees.');
      await saveHouse('budget', { budgetPaise });
      saved();
    });
  }
  return (
    <Sheet title="Project budget" action="Save budget" {...{ close, submit, ...state }}>
      <Amount label="Total budget" value={value} change={setValue} />
      <small>
        Include land and paperwork. Each full bill reduces your budget, even when you pay in
        instalments.
      </small>
    </Sheet>
  );
}

export function StageEditor({
  project,
  initial,
  close,
  saved,
}: Actions & { project: Project; initial: Area }) {
  const [stage, setStage] = useState(initial);
  const [progress, setProgress] = useState(project.progress?.[initial] ?? 0);
  const { run, ...state } = useSubmit();
  function submit() {
    run(async () => {
      await saveHouse('stage', { stage, progress });
      saved();
    });
  }
  return (
    <Sheet title="Build progress" action="Save current stage" {...{ close, submit, ...state }}>
      <label>
        Current stage
        <AreaSelect
          value={stage}
          onChange={(a) => {
            setStage(a);
            setProgress(project.progress?.[a] ?? 0);
          }}
        />
      </label>
      <small>{areas[stage].slice(1).join(' · ')}</small>
      <label>
        Work completed · {progress}%
        <input
          type="range"
          min="0"
          max="100"
          value={progress}
          onChange={(e) => setProgress(Number(e.target.value))}
        />
      </label>
      <div className="segment">
        {[0, 25, 50, 75, 100].map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={progress === n}
            onClick={() => setProgress(n)}
          >
            {n}%
          </button>
        ))}
      </div>
      <small>Each stage keeps its own progress, independently of spending.</small>
    </Sheet>
  );
}

type StageAction = (area: Area) => void;
export function Stages({ project, edit }: { project: Project; edit: StageAction }) {
  return (
    <section className="panel">
      <h2>Build stages</h2>
      <small>Choose a stage to make it current and update the work completed.</small>
      <div className="stage-grid">
        {areaKeys.map((a) => (
          <button className="bill-info" key={a} onClick={() => edit(a)}>
            <AreaArt area={a} />
            <span>
              {areas[a][0]}
              {a === project.stage && <small className="accent">Current stage</small>}
              <small>{areas[a].slice(1).join(' · ')}</small>
              <span className="meter">
                <i style={{ width: (project.progress?.[a] ?? 0) + '%' }} />
              </span>
            </span>
            {project.progress?.[a] ?? 0}%<ChevronRight size={17} />
          </button>
        ))}
      </div>
    </section>
  );
}

type Summary = ReturnType<typeof totals>;
function Budget({ t, budget, edit }: { t: Summary; budget?: number; edit: () => void }) {
  const left = budget ? budget - t.total : 0;
  const paise = budget ? Math.abs(left) : t.total;
  return (
    <section className="budget">
      <button onClick={edit} className="hero" aria-label="Edit project budget">
        <b className={left < 0 ? 'late' : ''}>
          {!budget ? 'Total billed' : left < 0 ? 'Over budget' : 'Budget left'}
        </b>
        <strong className={'figure ' + (money(paise).length > 8 ? 'long' : '')}>
          <CountUp value={paise} />
        </strong>
        <small>
          {budget ? 'of ' + money(budget) : 'Set budget'} <Pencil size={14} />
        </small>
        <Art type="house" />
      </button>
      <div className="two budget-totals">
        <div>
          <small>Paid</small>
          <strong>
            <CountUp value={t.paid} />
          </strong>
        </div>
        <div>
          <small>Unpaid bills</small>
          <strong>
            <CountUp value={t.due} />
          </strong>
        </div>
      </div>
      {budget ? (
        <details className="budget-info">
          <summary>{Math.round((t.total / budget) * 100)}% of budget used</summary>
          <small>Includes unpaid bills. Payments reduce the outstanding amount.</small>
          <div className="share-bar mt-2">
            <span style={{ flex: t.paid, background: '#11b79f' }} />
            <span style={{ flex: t.due, background: '#ff705e' }} />
            <span style={{ flex: Math.max(0, left) }} />
          </div>
        </details>
      ) : null}
    </section>
  );
}

function Breakdown({ t }: { t: Summary }) {
  const [byArea, setByArea] = useState(false);
  const rows = byArea
    ? areaKeys.map((area) => ({ area, name: areas[area][0], value: t.byArea[area] }))
    : costKeys.map((key) => ({ area: undefined, name: costs[key], value: t.byType[key] }));
  return (
    <section className="panel stack breakdown">
      <div className="spread">
        <h2>Costs by {byArea ? 'work area' : 'type'}</h2>
        <button className="link" onClick={() => setByArea(!byArea)}>
          {byArea ? 'By type' : 'By work area'} <ChevronRight size={15} />
        </button>
      </div>
      {rows
        .sort((a, b) => b.value - a.value)
        .map((row) => (
          <div key={row.name} className="cost-row">
            {row.area && <AreaArt area={row.area} />}
            <div className="grow">
              <div className="spread">
                <span>{row.name}</span>
                <b>{money(row.value)}</b>
              </div>
              <span className="meter">
                <i style={{ width: (100 * row.value) / (t.total || 1) + '%' }} />
              </span>
            </div>
          </div>
        ))}
    </section>
  );
}

export function Dashboard({
  project,
  bills,
  editBudget,
  editStage,
  more,
  ...actions
}: Overview &
  LedgerActions & {
    editBudget: () => void;
    editStage: StageAction;
    more: (unpaid: boolean) => void;
  }) {
  const t = totals(bills);
  const pending = bills
    .filter(due)
    .sort((a, b) => (a.dueDate || 'z').localeCompare(b.dueDate || 'z'));
  const stage = project.stage;
  return (
    <div className="dashboard-grid">
      <Budget t={t} budget={project.budgetPaise} edit={editBudget} />
      <button className="panel current" onClick={() => editStage(stage ?? 'site')}>
        <div className="spread">
          <h2>Current stage</h2>
          <Pencil size={18} />
        </div>
        <div className="spread">
          <b>{stage ? areas[stage][0] : 'Choose stage'}</b>
          <b>{stage ? (project.progress?.[stage] ?? 0) + '%' : ''}</b>
        </div>
        <span className="meter">
          <i style={{ width: (stage ? (project.progress?.[stage] ?? 0) : 0) + '%' }} />
        </span>
      </button>
      <section className="panel pending">
        <div className="spread">
          <h2>Bills to pay</h2>
          <button className="link" onClick={() => more(true)}>
            See all <ChevronRight size={16} />
          </button>
        </div>
        <BillList bills={pending.slice(0, 3)} {...actions} outstanding />
      </section>
      <Breakdown t={t} />
      <section className="panel stack rollup">
        <h2>Project costs</h2>
        <div className="spread">
          <div>
            Construction only<small>Excludes land &amp; documents</small>
          </div>
          <b>{money(t.construction)}</b>
        </div>
        <div className="spread">
          Land &amp; documents <b>{money(t.byArea.land)}</b>
        </div>
        <div className="spread">
          Whole project <strong>{money(t.total)}</strong>
        </div>
      </section>
      <section className="panel recent">
        <div className="spread">
          <h2>Recent expenses</h2>
          <button className="link" onClick={() => more(false)}>
            View all <ChevronRight size={16} />
          </button>
        </div>
        {bills.length ? (
          <BillList bills={bills.slice(0, 5)} {...actions} />
        ) : (
          <p className="empty">
            Add your first bill for the land, plans or building work. You can log payments as you
            go.
          </p>
        )}
      </section>
    </div>
  );
}
