import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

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
      className={`dark ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      data-theme="dark-modern"
      suppressHydrationWarning
    >
      <body className="antialiased select-none overflow-hidden" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
