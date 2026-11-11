import type { Config } from 'tailwindcss';

/*
 * Jetons de l'identité visuelle EventOps.
 * Les valeurs vivent dans assets/css/main.css (variables CSS en canaux RVB) :
 * changer une couleur se fait à un seul endroit, et les modificateurs d'opacité
 * (bg-canvas/50) restent disponibles.
 */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default <Partial<Config>>{
  theme: {
    extend: {
      colors: {
        // Surfaces, de la plus profonde à la plus claire
        canvas: token('canvas'),
        surface: token('surface'),
        raised: token('raised'),
        // Filets et contours
        line: {
          DEFAULT: token('line'),
          strong: token('line-strong'),
        },
        field: token('field'),
        // Texte
        ink: {
          DEFAULT: token('text'),
          muted: token('text-muted'),
          faint: token('text-faint'),
        },
        // Accent : action principale, focus, élément actif. Jamais un état.
        accent: {
          DEFAULT: token('accent'),
          hover: token('accent-hover'),
          ink: token('accent-ink'),
        },
        // États : réservés à leur sens (réussi, à surveiller, échec)
        ok: token('ok'),
        warn: token('warn'),
        danger: {
          DEFAULT: token('danger'),
          ink: token('danger-ink'),
        },
        // Échelle complète de l'accent, uniquement pour que Nuxt UI (ui.primary) reste cohérent
        // avec l'identité pour les quelques éléments internes qu'il colore lui-même. 500 = accent.
        steel: {
          50: '#eaf3ff',
          100: '#d4e7ff',
          200: '#a9cfff',
          300: '#7ab6ff',
          400: '#6bb0ff',
          500: '#4d9bff',
          600: '#2f7fe6',
          700: '#2565bd',
          800: '#1f4f93',
          900: '#1b3f73',
          950: '#112746',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      fontSize: {
        // Échelle : 12 (text-xs) / 14 (text-ui, corps) / 14 (text-sm) / 16 / 20 / 24 / 36
        ui: ['0.875rem', { lineHeight: '1.375rem' }],
      },
      borderRadius: {
        // Rayon unique de l'interface. Les classes rounded existantes ne sont pas modifiées.
        ui: 'var(--radius)',
      },
      keyframes: {
        'row-pulse': {
          '50%': { opacity: '0.45' },
        },
      },
      animation: {
        'row-pulse': 'row-pulse 1.6s ease-in-out infinite',
      },
    },
  },
};
