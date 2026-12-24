import pkg from './package.json';

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: false, // SPA Mode pour déploiement statique autonome servi par Fastify
  telemetry: false,

  modules: [
    '@nuxt/icon',
  ],

  css: [
    '~/assets/css/fonts.css',
    '~/assets/css/main.css',
  ],

  // Tailwind est branché directement sur PostCSS (tailwind.config.ts)
  postcss: {
    plugins: { tailwindcss: {}, autoprefixer: {} },
  },

  app: {
    head: {
      htmlAttrs: { lang: 'fr', class: 'dark' },
      title: 'EventOps',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Moteur de résilience de webhooks, coupe-circuits et console opérationnelle en temps réel' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        // Polices locales (voir assets/css/fonts.css) : préchargement des graisses les plus utilisées
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/ibm-plex-sans-latin-400-normal.woff2', crossorigin: 'anonymous' },
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/ibm-plex-sans-latin-500-normal.woff2', crossorigin: 'anonymous' },
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/jetbrains-mono-latin-400-normal.woff2', crossorigin: 'anonymous' },
      ],
    },
  },

  // Icônes embarquées dans l'application : aucune requête vers api.iconify.design à l'exécution.
  // `scan` repère les icônes écrites dans les fichiers .vue ; `icons` ajoute celles qui ne sont écrites
  // que dans des composables (navigation, notifications).
  icon: {
    provider: 'none',
    fallbackToApi: false,
    clientBundle: {
      scan: true,
      icons: [
        // composables (useNotify)
        'heroicons:check-circle',
        'heroicons:exclamation-circle',
        'heroicons:exclamation-triangle',
        'heroicons:information-circle',
        // navigation (useNav) et pied de barre
        'heroicons:squares-2x2','heroicons:bolt','heroicons:paper-airplane','heroicons:clock','heroicons:key','heroicons:users','heroicons:clipboard-document-list','heroicons:arrow-right-start-on-rectangle',
      ],
    },
  },

  nitro: {
    output: {
      publicDir: 'dist',
    },
  },

  runtimeConfig: {
    public: {
      appVersion: pkg.version, // affichée dans la signature de la page de connexion
      apiBase: '', // Chemin relatif par défaut (même origine en production)
      // Identifiants de démonstration affichés sur la page de connexion.
      // Vides par défaut : ils ne sont renseignés qu'en développement, via dashboard/.env
      // (NUXT_PUBLIC_DEMO_LOGIN_EMAIL / NUXT_PUBLIC_DEMO_LOGIN_PASSWORD). Valeurs lues à la compilation.
      demoLogin: {
        email: '',
        password: '',
      },
    },
  },
});
