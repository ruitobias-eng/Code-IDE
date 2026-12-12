'use client';

import React, { useEffect, useRef } from 'react';
import { ChevronRight } from 'lucide-react';

export interface ContextMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  dividerBefore?: boolean;
  onClick?: () => void;
  submenu?: ContextMenuItem[];
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, items, onClose }) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [hoveredSub, setHoveredSub] = React.useState<string | null>(null);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [onClose]);

  // Keep menu inside viewport
  const left = typeof window !== 'undefined' ? Math.min(x, window.innerWidth - 220) : x;
  const top = typeof window !== 'undefined' ? Math.min(y, window.innerHeight - 280) : y;

  return (
    <div
      ref={menuRef}
      style={{
        left,
        top,
        backgroundColor: 'var(--ide-elevated)',
        borderColor: 'var(--ide-border)',
        color: 'var(--ide-text)',
      }}
      className="fixed z-50 min-w-[205px] border py-1 shadow-xl text-xs"
      role="menu"
    >
      {items.map((item) => {
        const hasSub = Boolean(item.submenu && item.submenu.length > 0);
        return (
          <React.Fragment key={item.id}>
            {item.dividerBefore && (
              <div className="my-1 h-px" style={{ backgroundColor: 'var(--ide-border)' }} />
            )}
            <div
              className="relative"
              onMouseEnter={() => setHoveredSub(hasSub ? item.id : null)}
              onMouseLeave={() => {
                if (hoveredSub === item.id) setHoveredSub(null);
              }}
            >
              <button
                type="button"
                disabled={item.disabled}
                onClick={() => {
                  if (hasSub || item.disabled) return;
                  item.onClick?.();
                  onClose();
                }}
                className={`w-full flex items-center justify-between gap-4 px-3 py-1.5 text-left transition-colors whitespace-nowrap ${
                  item.disabled
                    ? 'opacity-40 cursor-not-allowed'
                    : item.danger
                    ? 'text-red-400 hover:bg-red-500/15'
                    : 'hover:bg-[var(--ide-accent)] hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {hasSub ? (
                  <ChevronRight className="w-3.5 h-3.5 opacity-80" />
                ) : item.shortcut ? (
                  <span className="font-mono-tabular text-[11px] opacity-65">{item.shortcut}</span>
                ) : null}
              </button>

              {hasSub && hoveredSub === item.id && item.submenu && (
                <div
                  style={{
                    backgroundColor: 'var(--ide-elevated)',
                    borderColor: 'var(--ide-border)',
                    color: 'var(--ide-text)',
                  }}
                  className="absolute left-full top-0 min-w-[185px] border py-1 shadow-xl z-50"
                >
                  {item.submenu.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      disabled={sub.disabled}
                      onClick={() => {
                        if (sub.disabled) return;
                        sub.onClick?.();
                        onClose();
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-1.5 text-left transition-colors whitespace-nowrap ${
                        sub.disabled
                          ? 'opacity-40 cursor-not-allowed'
                          : 'hover:bg-[var(--ide-accent)] hover:text-white'
                      }`}
                    >
                      <span>{sub.label}</span>
                      {sub.shortcut && (
                        <span className="font-mono-tabular text-[11px] opacity-65">{sub.shortcut}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};
