import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';

export interface ModalProps {
  isOpen?: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  maxWidth?: 'md' | 'lg' | 'xl' | '2xl' | '4xl' | '6xl';
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const MAX_WIDTH_CLASSES = {
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '4xl': 'max-w-4xl',
  '6xl': 'max-w-6xl',
};

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]';

/** Gemeinsames Fenster. Escape schließt es, und die Tabulatortaste bleibt darin. */
export const Modal: React.FC<ModalProps> = ({
  isOpen = true,
  onClose,
  title,
  subtitle,
  icon,
  maxWidth = 'xl',
  footer,
  children,
}) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    // Felder mit autoFocus haben den Fokus schon
    if (panel && !panel.contains(document.activeElement)) panel.focus();

    function handleKeyDown(e: KeyboardEvent) {
      // Bei mehreren Fenstern reagiert nur das oberste
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (!panel || dialogs[dialogs.length - 1] !== panel) return;
      if (e.key === 'Escape') {
        onCloseRef.current();
      } else if (e.key === 'Tab') {
        const items = panel.querySelectorAll<HTMLElement>(FOCUSABLE);
        const first = items[0];
        const last = items[items.length - 1];
        if (!first) return;
        const active = document.activeElement;
        if (e.shiftKey && (active === first || active === panel)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previous?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex max-h-full w-full flex-col overflow-hidden rounded-lg border border-control bg-panel text-fg outline-none ${MAX_WIDTH_CLASSES[maxWidth]}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line py-3 pr-3 pl-4 sm:pl-5">
          <div className="flex min-w-0 items-center gap-3 py-1.5">
            {icon && <span className="shrink-0 text-muted">{icon}</span>}
            <div className="min-w-0">
              <h2 id={titleId} className="text-[21px] leading-tight font-bold wrap-anywhere">
                {title}
              </h2>
              {subtitle && <p className="mt-1 text-[15px] text-muted">{subtitle}</p>}
            </div>
          </div>
          <Button
            variant="quiet"
            aria-label="Fenster schließen"
            className="px-2.5"
            onClick={onClose}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3 sm:px-5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
