'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { EASE_CINEMATIC } from '@/lib/motion';

export function SplitHeading({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const words = text.split(' ');
  return (
    <span className={className}>
      {words.map((word, idx) => (
        <span key={`${text}-${word}-${idx}`} className="inline-block overflow-hidden align-bottom mr-[0.26em]">
          <motion.span
            className="inline-block"
            initial={{ y: '28%' }}
            animate={{ y: 0 }}
            transition={{
              duration: 0.32,
              delay: idx * 0.03,
              ease: EASE_CINEMATIC,
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function ScrambleTitle({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(text);

  const triggerScramble = () => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    let iter = 0;
    const interval = setInterval(() => {
      setDisplay(
        text
          .split('')
          .map((ch, idx) => {
            if (ch === ' ') return ' ';
            if (idx < iter) return text[idx];
            return CHARS[Math.floor(Math.random() * CHARS.length)];
          })
          .join(''),
      );
      iter += 0.65;
      if (iter >= text.length) {
        clearInterval(interval);
        setDisplay(text);
      }
    }, 24);
  };

  return (
    <span onMouseEnter={triggerScramble} className={className}>
      {display}
    </span>
  );
}

export function KineticMarquee({ titles }: { titles: string[] }) {
  if (!titles.length) {
    return (
      <div
        aria-hidden="true"
        className="h-[41px] border-y border-subtle bg-surface/65 backdrop-blur-md"
      />
    );
  }
  const items = [...titles, ...titles];
  return (
    <div
      aria-hidden="true"
      className="h-[41px] overflow-hidden border-y border-subtle bg-surface/65 py-2.5 backdrop-blur-md"
    >
      <div className="animate-marquee flex items-center gap-8 text-xs font-semibold uppercase tracking-[0.26em] text-ink-secondary">
        {items.map((title, idx) => (
          <span key={`${title}-${idx}`} className="flex items-center gap-8 whitespace-nowrap">
            <span className="text-ink">{title}</span>
            <span className="h-1.5 w-1.5 rounded-full bg-brand" />
          </span>
        ))}
      </div>
    </div>
  );
}
