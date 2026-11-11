import pkg from './package.json';

export default defineNuxtConfig({
  compatibilityDate: '2024-04-03',
  ssr: false, // SPA Mode pour déploiement statique autonome servi par Fastify
  telemetry: false,

  modules: [
    '@nuxt/ui',
  ],

  css: [
    '~/assets/css/fonts.css',
    '~/assets/css/main.css',
  ],

  colorMode: {
    preference: 'dark',
    fallback: 'dark',
  },

  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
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

  ui: {
    global: true,
  },

  // Icônes embarquées dans l'application : aucune requête vers api.iconify.design à l'exécution.
  // `scan` repère les icônes écrites dans les fichiers .vue ; `icons` ajoute celles que Nuxt UI utilise en
  // interne et celles qui ne sont écrites que dans des composables (notifications).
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
        // Nuxt UI
        'heroicons:arrow-path-20-solid',
        'heroicons:arrows-up-down-20-solid',
        'heroicons:bars-arrow-down-20-solid',
        'heroicons:bars-arrow-up-20-solid',
        'heroicons:check-20-solid',
        'heroicons:chevron-double-left-20-solid',
        'heroicons:chevron-double-right-20-solid',
        'heroicons:chevron-down',
        'heroicons:chevron-down-20-solid',
        'heroicons:chevron-left-20-solid',
        'heroicons:chevron-right-20-solid',
        'heroicons:circle-stack-20-solid',
        'heroicons:magnifying-glass-20-solid',
        'heroicons:minus-20-solid',
        'heroicons:x-mark-20-solid',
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
