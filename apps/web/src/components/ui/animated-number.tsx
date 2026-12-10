'use client';

import React, { useEffect } from 'react';
import { animate, useMotionValue, useTransform, motion } from 'framer-motion';
import { formatINR } from '@/lib/utils';
import { MOTION_DURATION } from '@/lib/motion';

export function AnimatedPrice({ paise }: { paise: number }) {
  const mv = useMotionValue(paise);
  const display = useTransform(mv, (v) => formatINR(Math.round(v)));

  useEffect(() => {
    const controls = animate(mv, paise, {
      duration: MOTION_DURATION.base,
      ease: 'easeOut',
    });
    return () => controls.stop();
  }, [paise, mv]);

  return <motion.span>{display}</motion.span>;
}
