import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          /* Core backgrounds */
          bg:             '#050507',
          surface:        '#0C0C10',
          card:           'rgba(255,255,255,0.04)',

          /* Brand red */
          red:            '#E63030',
          'red-light':    '#FF6B6B',
          'red-dark':     '#CC2020',
          'red-glow':     'rgba(230,48,48,0.20)',
          'red-glow-sm':  'rgba(230,48,48,0.10)',

          /* Text */
          text:           '#F8F8FF',
          'text-secondary': '#8A8F9E',
          'text-muted':   '#4A5060',

          /* Borders */
          border:         'rgba(255,255,255,0.08)',
          'border-hover': 'rgba(255,255,255,0.16)',

          /* Legacy aliases — preserved for backward compat */
          dark:           '#050507',
          'dark-card':    '#0C0C10',
          'dark-surface': '#0C0C10',
          'dark-border':  'rgba(255,255,255,0.08)',
          gray:           '#8A8F9E',
          'gray-light':   '#4A5060',
          silver:         '#C0C0C0',
        },
      },
      fontFamily: {
        sans:    ['var(--font-inter)',  'system-ui', 'sans-serif'],
        display: ['var(--font-syne)',   'var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      backgroundImage: {
        /* Gradients */
        'gradient-radial':   'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic':    'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
        'gradient-red':      'linear-gradient(135deg, #E63030 0%, #FF6B6B 100%)',
        'gradient-red-hover':'linear-gradient(135deg, #FF4040 0%, #FF8080 100%)',
        'gradient-shimmer':  'linear-gradient(105deg, transparent 30%, rgba(255,255,255,0.16) 50%, transparent 70%)',

        /* Hero / section fills */
        'hero-gradient':
          'linear-gradient(135deg, #050507 0%, #120808 50%, #050507 100%)',
        'hero-gradient-light':
          'linear-gradient(135deg, #FFFFFF 0%, #FFF5F5 50%, #FFFFFF 100%)',

        /* Card fills */
        'card-gradient':
          'linear-gradient(145deg, rgba(230,48,48,0.06) 0%, rgba(230,48,48,0) 100%)',

        /* Glows */
        'glow-red':
          'radial-gradient(circle, rgba(230,48,48,0.18) 0%, transparent 70%)',
        'glow-red-circle':
          'radial-gradient(circle, rgba(230,48,48,0.22) 0%, rgba(230,48,48,0.06) 40%, transparent 70%)',
        'glow-red-soft':
          'radial-gradient(ellipse at center, rgba(230,48,48,0.10) 0%, transparent 60%)',
      },
      boxShadow: {
        /* Red glows */
        'glow':    '0 0 20px rgba(230,48,48,0.30)',
        'glow-lg': '0 0 40px rgba(230,48,48,0.42)',
        'glow-xl': '0 0 80px rgba(230,48,48,0.52)',
        'glow-sm': '0 0 10px rgba(230,48,48,0.22)',

        /* Card depth */
        'card':      '0 4px 24px rgba(0,0,0,0.10)',
        'card-dark': '0 4px 24px rgba(0,0,0,0.50)',
        'card-hover':'0 8px 48px rgba(230,48,48,0.18)',
        'card-glow': '0 0 0 1px rgba(230,48,48,0.12), 0 8px 40px rgba(0,0,0,0.45)',

        /* Premium elevation */
        'lifted':    '0 24px 64px rgba(0,0,0,0.60), 0 4px 16px rgba(0,0,0,0.40)',
        'inner-glow':'inset 0 0 24px rgba(230,48,48,0.08)',
      },
      animation: {
        /* Existing */
        'float':          'float 6s ease-in-out infinite',
        'float-slow':     'float 8s ease-in-out infinite',
        'float-fast':     'float 4s ease-in-out infinite',
        'pulse-glow':     'glow-pulse 3s ease-in-out infinite',
        'slide-up':       'slide-up 0.5s ease-out',
        'slide-down':     'slide-down 0.5s ease-out',
        'fade-in':        'fade-in 0.5s ease-out',
        'spin-slow':      'spin 8s linear infinite',
        'marquee':        'marquee 30s linear infinite',
        'marquee-reverse':'marquee-reverse 30s linear infinite',

        /* New */
        'shimmer':        'shimmer 2.4s ease-in-out infinite',
        'glow-breathe':   'glow-breathe 4s ease-in-out infinite',
        'gradient-shift': 'gradient-shift 8s ease infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%':       { transform: 'translateY(-18px)' },
        },
        'glow-pulse': {
          '0%, 100%': { boxShadow: '0 0 20px rgba(230,48,48,0.25)' },
          '50%':       { boxShadow: '0 0 48px rgba(230,48,48,0.55)' },
        },
        'glow-breathe': {
          '0%, 100%': { opacity: '0.6', transform: 'scale(1)' },
          '50%':       { opacity: '1',  transform: 'scale(1.06)' },
        },
        shimmer: {
          '0%':   { backgroundPosition: '-200% center' },
          '100%': { backgroundPosition:  '200% center' },
        },
        'gradient-shift': {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%':       { backgroundPosition: '100% 50%' },
        },
        'slide-up': {
          '0%':   { transform: 'translateY(24px)', opacity: '0' },
          '100%': { transform: 'translateY(0)',    opacity: '1' },
        },
        'slide-down': {
          '0%':   { transform: 'translateY(-24px)', opacity: '0' },
          '100%': { transform: 'translateY(0)',      opacity: '1' },
        },
        'fade-in': {
          '0%':   { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        marquee: {
          '0%':   { transform: 'translateX(0%)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        'marquee-reverse': {
          '0%':   { transform: 'translateX(-50%)' },
          '100%': { transform: 'translateX(0%)' },
        },
      },
    },
  },
  plugins: [],
};

export default config;
