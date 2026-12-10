export const MOTION_DURATION = {
  fast: 0.16,
  base: 0.26,
  slow: 0.36,
} as const;

export const EASE_CINEMATIC: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 30,
  mass: 0.8,
};

export const FADE_UP_VARIANTS = {
  hidden: { opacity: 0, y: 12 },
  visible: (idx = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATION.base,
      ease: EASE_CINEMATIC,
      delay: Math.min(idx * 0.035, 0.28),
    },
  }),
};
