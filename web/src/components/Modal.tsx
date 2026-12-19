import { useEffect, type ReactNode } from 'react';

// Dialog shell shared by every dialog (same look as the drawing settings dialog).
export function Modal({ title, onClose, children, footer, wide, className }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; className?: string;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  return (
    <div className="dlg-back modal" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={'dlg' + (wide ? ' wide' : '') + (className ? ` ${className}` : '')} role="dialog" aria-label={title}>
        <div className="dlg-h">{title}<button type="button" className="x" aria-label="Close" onClick={onClose}>×</button></div>
        <div className="dlg-b">{children}</div>
        {footer && <div className="dlg-f">{footer}</div>}
      </div>
    </div>
  );
}
