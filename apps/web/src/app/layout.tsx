import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/sora/600.css';
import '@fontsource/sora/700.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/playfair-display/700.css';
import './globals.css';
import { Providers } from '@/components/providers';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { PageTransition } from '@/components/page-transition';
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav';

const AiAssistantWidget = dynamic(
  () =>
    import('@/components/ai/ai-assistant-widget').then(
      (m) => m.AiAssistantWidget,
    ),
  { ssr: false },
);
const WebGLAuroraBackground = dynamic(
  () =>
    import('@/components/cinema/webgl-aurora-bg').then(
      (m) => m.WebGLAuroraBackground,
    ),
  { ssr: false },
);
const CurtainPreloader = dynamic(
  () =>
    import('@/components/cinema/curtain-preloader').then(
      (m) => m.CurtainPreloader,
    ),
  { ssr: false },
);
const LenisSmoothScroll = dynamic(
  () =>
    import('@/components/cinema/lenis-smooth-scroll').then(
      (m) => m.LenisSmoothScroll,
    ),
  { ssr: false },
);
const SpotlightCursor = dynamic(
  () =>
    import('@/components/cinema/spotlight-cursor').then(
      (m) => m.SpotlightCursor,
    ),
  { ssr: false },
);

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000',
  ),
  title: 'CineVerse — Book • Watch • Enjoy',
  description:
    'Book movie tickets seamlessly with live interactive seat maps, offers, and instant QR M-Tickets.',
  manifest: '/manifest.json',
  icons: {
    icon: '/favicon.svg',
  },
  openGraph: {
    title: 'CineVerse — Book • Watch • Enjoy',
    description:
      'Live interactive seat maps, theatre showtimes, and instant QR M-Tickets.',
    images: ['/og-image.svg'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="light" suppressHydrationWarning>
      <body className="relative flex min-h-screen flex-col font-sans bg-canvas text-ink pb-16 md:pb-0">
        <WebGLAuroraBackground />
        <CurtainPreloader />
        <LenisSmoothScroll />
        <SpotlightCursor />
        <Providers>
          <Navbar />
          <main className="relative z-10 flex-1">
            <PageTransition>{children}</PageTransition>
          </main>
          <AiAssistantWidget />
          <Footer />
          <MobileBottomNav />
        </Providers>
      </body>
    </html>
  );
}
