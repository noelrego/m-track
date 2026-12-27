import { acceptReceipt, maxBytes, storageHelp } from './localReceipts';
import { Camera, ChevronDown, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AreaArt } from './Artwork';
import {
  areaKeys,
  areas,
  costKeys,
  costs,
  methods,
  money,
  parseAmount,
  type Area,
  type Category,
  type Cost,
} from './model';

export function Sheet({
  title,
  close,
  children,
  submit,
  action,
  busy,
  stale,
  error,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  submit?: () => void;
  action?: string;
  busy?: boolean;
  stale?: boolean;
  error?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return createPortal(
    <dialog
      ref={dialog}
      aria-label={title}
      className="house house-sheet"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && !stale) submit?.();
        }}
      >
        <header className="spread">
          <div>
            <h2>{title}</h2>
            <small>House construction</small>
          </div>
          <button className="icon" type="button" disabled={busy} aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        <div className="sheet-body stack">{children}</div>
        {(error || action) && (
          <footer>
            {error && <p role="alert">{error}</p>}
            {stale ? (
              <button className="primary" type="button" onClick={() => window.location.reload()}>
                Reload project
              </button>
            ) : (
              action && (
                <button className="primary" type="submit" disabled={busy}>
                  {busy ? 'Saving…' : action}
                </button>
              )
            )}
          </footer>
        )}
      </form>
    </dialog>,
    document.body,
  );
}

export function Amount({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (s: string) => void;
}) {
  const [focus, setFocus] = useState(false);
  return (
    <label className="amount spread">
      {label}
      <input
        inputMode="decimal"
        placeholder="₹0"
        required
        value={!focus && parseAmount(value) ? money(parseAmount(value)) : value}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}

export function AreaSelect({ value, onChange }: { value: Area; onChange: (a: Area) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Area)}>
      {areaKeys.map((a) => (
        <option key={a} value={a}>
          {areas[a][0]}
        </option>
      ))}
    </select>
  );
}

export function CategoryFields({
  category: c,
  update,
}: {
  category: Category;
  update: (c: Category) => void;
}) {
  return (
    <div className="stack compact">
      <div className="two">
        <label>
          Work area
          <AreaSelect value={c.area} onChange={(area) => update({ ...c, area, detail: '' })} />
        </label>
        <label>
          Subcategory
          <select value={c.detail ?? ''} onChange={(e) => update({ ...c, detail: e.target.value })}>
            <option value="">General</option>
            {c.detail && !areas[c.area].includes(c.detail) && (
              <option value={c.detail}>{c.detail}</option>
            )}
            {areas[c.area].slice(1).map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Cost type
        <select value={c.type} onChange={(e) => update({ ...c, type: e.target.value as Cost })}>
          {costKeys.map((k) => (
            <option value={k} key={k}>
              {costs[k]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function PaymentFields({
  method,
  setMethod,
}: {
  method: string;
  setMethod: (m: string) => void;
}) {
  return (
    <label className="spread method">
      Paid by
      <select value={method} onChange={(e) => setMethod(e.target.value)}>
        {methods.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
    </label>
  );
}

export function DateReceipt({
  date,
  setDate,
  file,
  setFile,
  payment = false,
}: {
  date: string;
  setDate: (d: string) => void;
  file?: File;
  setFile: (file?: File) => void;
  payment?: boolean;
}) {
  return (
    <div className="two dates">
      <label>
        {payment ? 'Payment date' : 'Date'}
        <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <div>
        <small>{payment ? 'Payment receipt' : 'Receipt'}</small>
        {file ? (
          <button
            type="button"
            className="attach"
            aria-label="Remove receipt"
            onClick={() => setFile()}
          >
            <span>{file.name}</span>
            <X size={16} />
          </button>
        ) : (
          <label className="attach">
            <Camera size={18} />
            Add receipt
            <input type="file" accept={acceptReceipt} onChange={(e) => setFile(e.target.files?.[0])} />
          </label>
        )}
      </div>
      <small className="device-hint">
        {file ? storageHelp : 'On this device only · Photo or PDF up to 20 MB'}
      </small>
      {file && file.size > maxBytes && <p role="alert">Choose a file up to 20 MB.</p>}
    </div>
  );
}

export function Disclosure({
  title,
  children,
  area,
  initiallyOpen,
}: {
  title: string;
  children: ReactNode;
  area?: Area;
  initiallyOpen?: boolean;
}) {
  return (
    <details open={initiallyOpen}>
      <summary>
        {area && <AreaArt area={area} />}
        <span>{title}</span>
        <ChevronDown size={18} />
      </summary>
      <div className="stack">{children}</div>
    </details>
  );
}
