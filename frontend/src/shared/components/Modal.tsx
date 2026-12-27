import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  children: ReactNode;
  description?: string;
  footer?: ReactNode;
  isOpen: boolean;
  onClose: () => void;
  title: string;
  action?: ReactNode;
  className?: string;
}

export function Modal({
  children,
  description,
  footer,
  isOpen,
  onClose,
  title,
  action,
  className = '',
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!isOpen || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [isOpen]);
  if (!isOpen || typeof document === 'undefined') return null;
  return createPortal(
    <dialog
      ref={ref}
      className={'sheet ' + className}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-inside">
        <header>
          <h2 id={id}>{title}</h2>
          {action}
          <button type="button" aria-label="Close" className="round" onClick={onClose}>
            <X size={19} />
          </button>
        </header>
        {description && <p className="sheet-desc">{description}</p>}
        <div className="sheet-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </dialog>,
    document.body,
  );
}
