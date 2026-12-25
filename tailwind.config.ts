const config = {
  darkMode: ['class'],
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
  ],
  prefix: '',
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        xs: '480px',
        '2xl': '1400px',
      },
    },
    extend: {
      spacing: {
        '8': '2rem',
      },
      backgroundImage: {
        'blush-gradient':
          'linear-gradient(135deg, hsl(var(--primary) / 0.08) 0%, hsl(var(--secondary) / 0.12) 100%)',
        'dark-blush-gradient':
          'linear-gradient(135deg, hsl(var(--primary) / 0.4) 0%, hsl(var(--secondary) / 0.15) 100%)',
      },
      colors: {
        // Modo claro (neutro)
        blush: '#D9D9D9',
        blushLight: '#EDEDED',
        nude: '#CFCFCF',
        gold: '#FFBD59',
        goldHover: '#F5AE3F',
        goldAccent: '#B8791E',
        cream: '#F2F2F2',
        text: '#1F1F1F',
        mutedText: '#666666',

        // Modo oscuro (negro neutro)
        darkBackground: '#0F0F0F',
        darkCard: '#1C1C1C',
        darkNude: '#2A2A2A',
        darkGold: '#FFBD59',
        darkText: '#EBEBEB',
        darkMuted: '#262626',
        darkBeige: '#A0A0A0',
        
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
      },
    },
  },
};

module.exports = config;
