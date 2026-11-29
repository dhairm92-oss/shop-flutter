const token = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Noto Sans Arabic', 'sans-serif']
      },
      colors: {
        background: token('background'),
        surface: {
          DEFAULT: token('surface'),
          muted: token('surface-muted')
        },
        border: token('border'),
        content: {
          DEFAULT: token('text'),
          muted: token('text-muted')
        },
        primary: {
          DEFAULT: token('primary'),
          foreground: token('primary-foreground')
        },
        accent: token('accent'),
        success: token('success'),
        warning: token('warning'),
        danger: token('danger'),
        navy: {
          950: '#070B1C',
          900: '#0B1026',
          800: '#111838',
          700: '#1A224A',
          600: '#313A6E'
        }
      },
      backgroundImage: {
        'accent-gradient': 'var(--gradient-accent)'
      },
      boxShadow: {
        soft: 'var(--shadow-soft)',
        layered: 'var(--shadow-layered)',
        glow: 'var(--shadow-glow)'
      },
      borderRadius: {
        card: 'var(--radius-card)',
        control: 'var(--radius-control)'
      },
      backdropBlur: {
        glass: 'var(--glass-blur)'
      }
    }
  },
  plugins: []
};
