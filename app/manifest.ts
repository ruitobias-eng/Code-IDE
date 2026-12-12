import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'CODE IDE',
    short_name: 'CODE IDE',
    description:
      'Modular browser-based Integrated Development Environment (PWA) for Web, Mobile, Full Stack, and AI-assisted software engineering.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#141517',
    theme_color: '#18181b',
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
