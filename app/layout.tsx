import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#18181b',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'CODE IDE',
  description:
    'Modular browser-based Integrated Development Environment (PWA) for Web, Mobile, Full Stack, and AI-assisted software engineering.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'CODE IDE',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'CODE IDE',
    description:
      'Modular browser-based Integrated Development Environment (PWA) for Web, Mobile, Full Stack, and AI-assisted software engineering.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CODE IDE',
    description:
      'Modular browser-based Integrated Development Environment (PWA) for Web, Mobile, Full Stack, and AI-assisted software engineering.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className="dark"
      data-theme="dark-modern"
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
      </head>
      <body className="antialiased select-none overflow-hidden" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
