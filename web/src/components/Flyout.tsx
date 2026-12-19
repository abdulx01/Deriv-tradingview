import { useEffect, useRef, type ReactNode } from 'react';

// A small popup menu at a screen position; closes on any pointer press outside it or on Escape.
export function Flyout({ at, onClose, children }: { at: { left: number; top: number }; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (ev: PointerEvent) => { if (!ref.current?.contains(ev.target as Node)) onClose(); };
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') onClose(); };
    setTimeout(() => window.addEventListener('pointerdown', down), 0);   // not the press that opened it
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', down); window.removeEventListener('keydown', key); };
  }, [onClose]);
  return <div ref={ref} className="flyout" style={{ left: at.left, top: at.top }}>{children}</div>;
}

export const Star = ({ on, onToggle }: { on: boolean; onToggle: () => void }) => (
  <i className={'star' + (on ? ' on' : '')} title={on ? 'Remove from favorites' : 'Add to favorites'}
    onClick={(ev) => { ev.stopPropagation(); onToggle(); }}>{on ? '★' : '☆'}</i>
);
