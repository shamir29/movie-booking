import type { Config } from 'tailwindcss';

const withAlpha = (variable: string) => `rgb(var(${variable}) / <alpha-value>)`;

const config: Config = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: withAlpha('--bg-canvas'),
        surface: withAlpha('--bg-surface'),
        elevated: withAlpha('--bg-elevated'),
        subtle: withAlpha('--border-subtle'),
        ink: {
          DEFAULT: withAlpha('--text-ink'),
          secondary: withAlpha('--text-ink-secondary'),
          muted: withAlpha('--text-ink-muted'),
        },
        brand: {
          DEFAULT: withAlpha('--brand-primary'),
          light: withAlpha('--brand-primary-light'),
          hover: withAlpha('--brand-primary-hover'),
          ink: withAlpha('--brand-ink'),
          foreground: withAlpha('--brand-foreground'),
        },
        gold: {
          DEFAULT: withAlpha('--gold-accent'),
          ink: withAlpha('--gold-ink'),
        },
        violet: {
          DEFAULT: withAlpha('--violet-accent'),
          magenta: withAlpha('--violet-magenta'),
          ink: withAlpha('--violet-ink'),
        },
        semantic: {
          success: withAlpha('--status-success'),
          warning: withAlpha('--status-warning'),
          danger: withAlpha('--status-danger'),
          info: withAlpha('--status-info'),
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Sora', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        heading: ['Sora', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'fluid-hero': ['clamp(2.25rem, 4.5vw, 4.25rem)', { lineHeight: '1.05', letterSpacing: '-0.025em' }],
        'fluid-h2': ['clamp(1.5rem, 2.5vw, 2.25rem)', { lineHeight: '1.15', letterSpacing: '-0.02em' }],
      },
      borderRadius: {
        card: '1.25rem',
        control: '0.75rem',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        glow: 'var(--shadow-glow)',
        'violet-glow': '0 12px 34px -10px rgba(109, 74, 255, 0.28)',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
