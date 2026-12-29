import React, { useEffect, useRef } from 'react';

/**
 * Mobile-friendly bottom sheet / dialog.
 * - Locks background scrolling without losing scroll position (iOS Safari + Android).
 * - Uses dynamic viewport height (with vh fallback) so it stays above the keyboard.
 * - Respects safe-area insets (notch / home indicator).
 * - Closes on Escape, backdrop tap, or the drag handle.
 */
export default function BottomSheet({ onClose, children, className = '', labelledBy = '' }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const body = document.body;
    const html = document.documentElement;
    const prev = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      htmlOverflow: html.style.overflow,
    };

    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      body.style.position = prev.position;
      body.style.top = prev.top;
      body.style.left = prev.left;
      body.style.right = prev.right;
      body.style.width = prev.width;
      body.style.overflow = prev.overflow;
      html.style.overflow = prev.htmlOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      window.scrollTo(0, scrollY);
    };
  }, []);

  return (
    <div
      className="sheet-backdrop fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy || undefined}
        className={`mobile-sheet relative w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-4 pt-2 shadow-2xl sm:max-h-[90vh] sm:rounded-2xl sm:p-5 sm:pt-5 ${className}`}
      >
        <button
          type="button"
          onClick={() => onCloseRef.current?.()}
          aria-label="Close"
          className="mx-auto mb-2 flex w-full items-center justify-center py-1.5 sm:hidden"
        >
          <span className="h-1.5 w-10 rounded-full bg-slate-200" />
        </button>
        {children}
      </div>
    </div>
  );
}
