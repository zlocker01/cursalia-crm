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
        // Modo claro
        blush: '#C9A7A1',
        blushLight: '#E7D7D3',
        nude: '#D8B8B2',
        gold: '#B89B68',
        cream: '#F6F2F1',
        text: '#4E403D',
        mutedText: '#7A6C69',
        
        // Modo oscuro
        darkBackground: '#1A1717',
        darkCard: '#2D2222',
        darkNude: '#8A3B3E',
        darkGold: '#B78E3D',
        darkText: '#F0E6D2',
        darkMuted: '#3B2F2F',
        darkBeige: '#A1998A',
        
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
