'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export function CurtainPreloader() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || window.innerWidth < 1024) return;
    if (sessionStorage.getItem('lumora_intro_seen')) return;
    sessionStorage.setItem('lumora_intro_seen', '1');
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 750);
    return () => clearTimeout(timer);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-canvas"
        >
          <motion.div
            initial={{ x: 0 }}
            animate={{ x: '-100%' }}
            transition={{ duration: 0.65, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-canvas via-surface to-elevated border-r border-brand/20"
          />
          <motion.div
            initial={{ x: 0 }}
            animate={{ x: '100%' }}
            transition={{ duration: 0.65, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-canvas via-surface to-elevated border-l border-brand/20"
          />
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1.1, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="relative z-10 text-center"
          >
            <p className="font-display text-3xl font-bold tracking-tight text-ink">
              Lum<span className="text-brand">ora</span>
            </p>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.35em] text-brand">
              The Private Screening
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
