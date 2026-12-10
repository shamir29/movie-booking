'use client';

import React, { useEffect, useRef, useState } from 'react';

export function SpotlightCursor() {
  const ref = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    if (reduced || !finePointer) return;
    setEnabled(true);

    const onMove = (e: PointerEvent) => {
      if (!ref.current) return;
      ref.current.style.transform = `translate3d(${e.clientX - 160}px, ${e.clientY - 160}px, 0)`;
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  if (!enabled) return null;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-30 h-80 w-80 rounded-full opacity-40 transition-opacity duration-300"
      style={{
        background:
          'radial-gradient(circle, rgba(232, 194, 122, 0.11) 0%, rgba(124, 92, 255, 0.06) 40%, transparent 70%)',
        willChange: 'transform',
      }}
    />
  );
}
