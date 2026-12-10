import React from 'react';

export function CineVerseLogo({
  size = 'md',
  showTagline = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}) {
  const iconSize = size === 'sm' ? 32 : size === 'lg' ? 46 : 38;
  const textSize =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-sm"
      >
        <defs>
          <linearGradient id="cv-ribbon-top" x1="8" y1="8" x2="54" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#B91C1C" />
            <stop offset="55%" stopColor="#EF4444" />
            <stop offset="100%" stopColor="#DC2626" />
          </linearGradient>
          <linearGradient id="cv-ribbon-bot" x1="10" y1="34" x2="54" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#18181B" />
            <stop offset="55%" stopColor="#991B1B" />
            <stop offset="100%" stopColor="#DC2626" />
          </linearGradient>
          <linearGradient id="cv-play" x1="25" y1="22" x2="43" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EF4444" />
            <stop offset="100%" stopColor="#991B1B" />
          </linearGradient>
        </defs>

        {/* Dark inner ribbon depth */}
        <path
          d="M48 20C43 13 33 10 23 14C13 18 8 28 10 38C12 49 23 56 36 55C42 54.5 47 52 50 48L41 42C37 45.5 30 46 25 43C20 40 18 33 21 27C24 21 32 19 39 23L48 20Z"
          fill="#111827"
        />

        {/* Upper crimson film-strip arc */}
        <path
          d="M52 19C46 9 33 5 21 10C11 14.5 6 24.5 8.5 34.5C11 26 17 20 26 17.5C34 15.2 41.5 17 47 22L52 19Z"
          fill="url(#cv-ribbon-top)"
        />

        {/* Lower crimson-obsidian film-strip arc */}
        <path
          d="M8.5 34.5C9.5 47 21 56.5 35 56C43 55.6 49 52 52 47L43 41C38.5 45.5 31 47 24.5 43.5C18.5 40 15.5 33.5 17.5 27C14 29 10.5 31.5 8.5 34.5Z"
          fill="url(#cv-ribbon-bot)"
        />

        {/* Film-reel perforations */}
        <rect x="17" y="13" width="3.8" height="3.2" rx="0.7" transform="rotate(-24 17 13)" fill="#FFFFFF" />
        <rect x="23" y="10.8" width="3.8" height="3.2" rx="0.7" transform="rotate(-14 23 10.8)" fill="#FFFFFF" />
        <rect x="29.5" y="9.8" width="3.8" height="3.2" rx="0.7" transform="rotate(-4 29.5 9.8)" fill="#FFFFFF" />
        <rect x="13" y="40.5" width="3.8" height="3.2" rx="0.7" transform="rotate(35 13 40.5)" fill="#FFFFFF" />
        <rect x="17.5" y="45.5" width="3.8" height="3.2" rx="0.7" transform="rotate(24 17.5 45.5)" fill="#FFFFFF" />
        <rect x="23.5" y="49" width="3.8" height="3.2" rx="0.7" transform="rotate(14 23.5 49)" fill="#FFFFFF" />

        {/* Centered Play Triangle */}
        <path
          d="M27.5 22.8C27.5 21.8 28.6 21.2 29.5 21.7L43.2 30.8C44 31.3 44 32.7 43.2 33.2L29.5 42.3C28.6 42.8 27.5 42.2 27.5 41.2V22.8Z"
          fill="url(#cv-play)"
        />

        {/* Top-right 4-point crimson sparkle */}
        <path
          d="M54 6L55.5 10.5L60 12L55.5 13.5L54 18L52.5 13.5L48 12L52.5 10.5L54 6Z"
          fill="#DC2626"
        />
      </svg>

      <span className="flex flex-col leading-none">
        <span className={`font-display font-bold tracking-tight text-ink ${textSize}`}>
          Cine<span className="text-[#DC2626]">Verse</span>
        </span>
        {showTagline && (
          <span className="mt-1 hidden text-[9px] font-semibold uppercase tracking-[0.26em] text-ink-secondary sm:block">
            Book &bull; Watch &bull; Enjoy
          </span>
        )}
      </span>
    </span>
  );
}

export const LumoraLogo = CineVerseLogo;
