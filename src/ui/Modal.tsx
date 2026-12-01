import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconButton } from './Button';
import { Button } from './Button';
import { cx } from './cx';

export interface ModalProps {
  open?: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children?: ReactNode;
  /** Rodapé (botões). Um único `primary`. */
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Impede fechar por Esc/clique fora (ex.: troca de senha obrigatória). */
  dismissible?: boolean;
  className?: string;
}

/** Janela modal: radius-xl, shadow-lg, foco preso e Esc para fechar. */
export function Modal({ open = true, title, subtitle, onClose, children, footer, size = 'md', dismissible = true, className }: ModalProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  // onClose em ref: lambdas inline não podem reexecutar o efeito (e roubar o foco a cada render).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) onCloseRef.current();
      if (e.key === 'Tab' && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [open, dismissible]);
  if (!open) return null;
  return (
    <div className="ma-modal__overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && dismissible) onClose(); }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className={cx('ma-modal', `ma-modal--${size}`, className)}>
        <header className="ma-modal__head">
          <div>
            <h2 id={titleId} className="ma-modal__title">{title}</h2>
            {subtitle ? <p className="ma-card__sub">{subtitle}</p> : null}
          </div>
          {dismissible ? <IconButton icon="x" label="Fechar" size="sm" onClick={onClose} /> : null}
        </header>
        <div className="ma-modal__body">{children}</div>
        {footer ? <footer className="ma-modal__foot">{footer}</footer> : null}
      </div>
    </div>
  );
}

export interface ConfirmDialogProps {
  open?: boolean;
  title: ReactNode;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}

/** Confirmação de ação destrutiva ou irreversível. */
export function ConfirmDialog({ open = true, title, message, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', onConfirm, onCancel, busy }: ConfirmDialogProps) {
  return (
    <Modal open={open} title={title} onClose={onCancel} size="sm"
      footer={<><Button variant="secondary" onClick={onCancel} disabled={busy}>{cancelLabel}</Button><Button onClick={onConfirm} disabled={busy}>{confirmLabel}</Button></>}>
      <p className="text-body text-ink-muted">{message}</p>
    </Modal>
  );
}
