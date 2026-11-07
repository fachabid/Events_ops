export default defineNuxtConfig({
  compatibilityDate: '2024-04-03',
  ssr: false, // SPA Mode pour déploiement statique autonome servi par Fastify
  telemetry: false,

  modules: [
    '@nuxt/ui',
  ],

  css: [
    '~/assets/css/main.css',
  ],

  colorMode: {
    preference: 'dark',
    fallback: 'dark',
  },

  app: {
    head: {
      title: 'EventOps — Webhook Reliability Console',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Moteur de résilience de webhooks, coupe-circuits et console opérationnelle en temps réel' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap' },
      ],
    },
  },

  ui: {
    global: true,
  },

  nitro: {
    output: {
      publicDir: 'dist',
    },
  },

  runtimeConfig: {
    public: {
      apiBase: '', // Chemin relatif par défaut (même origine en production)
    },
  },
});
