'use client';

import { useEffect } from 'react';

export function LenisSmoothScroll() {
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isMobileOrCoarse =
      window.innerWidth < 1024 ||
      window.matchMedia('(pointer: coarse)').matches;
    if (reduced || isMobileOrCoarse) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    const timer = setTimeout(async () => {
      if (cancelled) return;
      const [{ default: Lenis }, { default: gsap }, { ScrollTrigger }] =
        await Promise.all([
          import('lenis'),
          import('gsap'),
          import('gsap/ScrollTrigger'),
        ]);
      if (cancelled) return;

      gsap.registerPlugin(ScrollTrigger);

      const lenis = new Lenis({
        duration: 1.05,
        smoothWheel: true,
        touchMultiplier: 1.5,
      });

      lenis.on('scroll', ScrollTrigger.update);

      const tick = (time: number) => {
        lenis.raf(time * 1000);
      };
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      cleanup = () => {
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      cleanup?.();
    };
  }, []);

  return null;
}
