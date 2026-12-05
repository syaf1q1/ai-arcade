// AI Arcade — Nuxt 4 app: pages + server routes that forward an allowlist to the gateway.
export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  ssr: false,
  devtools: { enabled: false },
  // Fonts are bundled from npm (SIL Open Font License) so the app makes no external font requests.
  css: [
    '@fontsource-variable/inter',
    '@fontsource-variable/space-grotesk',
    '@fontsource-variable/jetbrains-mono',
    '~/assets/main.css',
  ],
  app: {
    pageTransition: { name: 'page', mode: 'out-in' },
    head: {
      title: 'AI Arcade — After Hours',
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }, { name: 'theme-color', content: '#080B14' }],
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '16x16 32x32 48x48 64x64' },
        { rel: 'icon', type: 'image/png', href: '/icon-192.png', sizes: '192x192' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ],
    },
  },
  runtimeConfig: {
    // server-only: the browser can never choose the upstream
    gatewayUrl: process.env.GATEWAY_URL || 'http://127.0.0.1:8300',
  },
  routeRules: {
    '/**': {
      headers: {
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      },
    },
    '/api/**': { headers: { 'Cache-Control': 'no-store' } },
  },
  devServer: { port: 3100, host: '127.0.0.1' },
})
