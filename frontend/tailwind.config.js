/** Colours are CSS variables (see styles/index.css) so light and dark share one set of classes. */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: token('ink'), soft: token('ink-soft'), line: token('ink-line') },
        paper: token('paper'),
        coral: { DEFAULT: token('coral'), dim: token('coral-dim') },
        teal: { DEFAULT: token('teal'), bright: token('teal-bright') },
        slate: { mute: token('slate-mute'), faint: token('slate-faint') },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
      },
      backgroundImage: {
        brand: 'linear-gradient(45deg, #ffa62b 0%, #ff4d67 48%, #a855f7 100%)',
      },
      keyframes: {
        sheetIn: { from: { transform: 'translateY(24px)', opacity: '0' }, to: { transform: 'translateY(0)', opacity: '1' } },
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
        heartPop: {
          '0%': { transform: 'scale(0)', opacity: '0' },
          '25%': { transform: 'scale(1.2)', opacity: '1' },
          '45%': { transform: 'scale(0.95)', opacity: '1' },
          '70%': { transform: 'scale(1)', opacity: '1' },
          '100%': { transform: 'scale(1.1)', opacity: '0' },
        },
        float: { '0%, 100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-10px)' } },
        ping2: { '75%, 100%': { transform: 'scale(2.4)', opacity: '0' } },
      },
      animation: {
        sheet: 'sheetIn 0.22s ease-out',
        fade: 'fadeIn 0.2s ease-out',
        heart: 'heartPop 0.9s ease-out forwards',
        float: 'float 5s ease-in-out infinite',
        radar: 'ping2 2.2s cubic-bezier(0, 0, 0.2, 1) infinite',
      },
    },
  },
  plugins: [],
};
