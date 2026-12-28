import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/** Calls `onDismiss` on a press outside every given ref, or with true on Escape, while `active`. */
export function useDismiss(active, refs, onDismiss) {
  useEffect(() => {
    if (!active) return undefined;
    const onDown = (e) => {
      if (!refs.some((r) => r.current?.contains(e.target))) onDismiss();
    };
    const onKey = (e) => e.key === 'Escape' && onDismiss(true);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, onDismiss]);
}

/**
 * Button with a panel below it. `button(props, open)` renders the trigger and `children(close)` the
 * panel. Closes on an outside press, on Escape (focus returns to the trigger) and when focus leaves.
 * With role="menu" the arrow keys move between the items.
 */
export function Dropdown({ button, children, role, label, className = '', panelClass = '', onOpen }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const close = useCallback((returnFocus) => {
    setOpen(false);
    if (returnFocus === true) trigger.current?.focus();
  }, []);
  useDismiss(open, [root], close);
  const onKeyDown = (e) => {
    if (role !== 'menu' || !open || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const items = [...root.current.querySelectorAll('[role=menuitem]')];
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + items.length) % items.length]?.focus();
  };
  return (
    <div
      ref={root}
      className={className}
      onKeyDown={onKeyDown}
      onBlur={(e) => open && e.relatedTarget && !root.current.contains(e.relatedTarget) && close()}
    >
      {button(
        {
          ref: trigger,
          type: 'button',
          'aria-expanded': open,
          'aria-haspopup': role === 'menu' ? 'menu' : undefined,
          onClick: () => {
            if (!open) onOpen?.();
            setOpen(!open);
          },
        },
        open
      )}
      {open && (
        <div role={role} aria-label={label} className={`absolute top-full z-50 mt-1.5 rounded-xs border border-line-strong bg-white shadow-pop animate-pop overflow-hidden ${panelClass}`}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)';

/** Dialog at page level, wherever it is used. Focus moves in when it opens, stays inside, and returns when it closes. */
export function Modal({ open, title, onClose, children, footer, width = 'max-w-lg' }) {
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    const body = box.current?.querySelector('[data-modal-body]');
    (body?.querySelector('input:not(:disabled), select, textarea') || box.current)?.focus({ preventScroll: true });
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  const onKeyDown = (e) => {
    if (e.key === 'Escape') return onClose?.();
    if (e.key !== 'Tab') return undefined;
    const items = [...box.current.querySelectorAll(FOCUSABLE)];
    const first = items[0];
    const last = items.at(-1);
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === box.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first.focus();
    }
    return undefined;
  };
  return createPortal(
    <div className="fixed inset-0 z-[55] flex items-start justify-center px-4 pt-[7vh] bg-navy-950/50 animate-fade" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onKeyDown={onKeyDown} className={`flex flex-col w-full ${width} max-h-[86vh] rounded-xs bg-white shadow-pop animate-pop focus:outline-none`}>
        <header className="flex items-center justify-between gap-4 px-5 min-h-[50px] rounded-t-xs bg-navy-900 text-white">
          <h2 className="text-[16px] text-white">{title}</h2>
          <button type="button" className="flex items-center justify-center size-8 -mr-2 rounded-xs text-navy-200 transition-colors duration-100 hover:bg-navy-800 hover:text-white focus-visible:outline-white" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div data-modal-body className="p-5 overflow-y-auto">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2.5 px-5 py-3.5 rounded-b-xs border-t border-line bg-subtle">{footer}</footer>}
      </div>
    </div>,
    document.body
  );
}
