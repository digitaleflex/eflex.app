/** @type {import('tailwindcss').Config} */
module.exports = {
  // Thème clair unique (issue #220) : la classe `dark` n'est plus jamais posée, donc `dark:` ne s'applique jamais.
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/lib/**/*.{js,ts,tsx}',
    './src/hooks/**/*.{js,ts,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: '1rem', sm: '1.5rem', lg: '2rem' },
      screens: { '2xl': '1280px' },
    },
    extend: {
      colors: {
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
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        warning: {
          DEFAULT: 'hsl(var(--warning))',
          foreground: 'hsl(var(--warning-foreground))',
          surface: 'hsl(var(--warning-surface))',
        },
        success: {
          DEFAULT: 'hsl(var(--success))',
          foreground: 'hsl(var(--success-foreground))',
        },
        info: {
          DEFAULT: 'hsl(var(--info))',
          foreground: 'hsl(var(--info-foreground))',
        },
        'surface-raised': {
          DEFAULT: 'hsl(var(--surface-raised))',
          foreground: 'hsl(var(--surface-raised-foreground))',
        },
        eflexnavy: 'hsl(var(--eflex-navy))',
        eflexroyalblue: 'hsl(var(--eflex-royalblue))',
        eflexblue: 'hsl(var(--eflex-blue))',
        eflexsky: 'hsl(var(--eflex-sky))',
        terminal: {
          DEFAULT: 'hsl(var(--terminal))',
          foreground: 'hsl(var(--terminal-foreground))',
          border: 'hsl(var(--terminal-border))',
          muted: {
            DEFAULT: 'hsl(var(--terminal-muted))',
            foreground: 'hsl(var(--terminal-muted-foreground))',
          },
          'line-number': 'hsl(var(--terminal-line-number))',
          live: 'hsl(var(--terminal-live))',
          done: 'hsl(var(--terminal-done))',
          accent: 'hsl(var(--terminal-accent))',
          warn: {
            DEFAULT: 'hsl(var(--terminal-warn))',
            surface: 'hsl(var(--terminal-warn-surface))',
          },
          error: {
            DEFAULT: 'hsl(var(--terminal-error))',
            surface: 'hsl(var(--terminal-error-surface))',
          },
        },
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        DEFAULT: 'var(--radius-md)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
        '2xl': 'var(--radius-2xl)',
        '3xl': 'var(--radius-3xl)',
        control: 'var(--radius-control)',
        pill: 'var(--radius-pill)',
      },
      spacing: {
        gutter: 'var(--space-gutter)',
        stack: 'var(--space-stack)',
        section: 'var(--space-section)',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
        display: ['var(--font-display)', 'var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      // Échelle fluide : un seul réglage, lisible de 375px à 1440px.
      fontSize: {
        'display-sm': ['clamp(2rem, 5vw, 2.75rem)', { lineHeight: '1.12', letterSpacing: '-0.025em' }],
        display: ['clamp(2.5rem, 6.5vw, 4.5rem)', { lineHeight: '1.05', letterSpacing: '-0.03em' }],
        'lead-lg': ['clamp(1.0625rem, 1.6vw, 1.25rem)', { lineHeight: '1.6' }],
      },
      letterSpacing: {
        tightest: '-0.03em',
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        primary: '0 8px 24px -8px hsl(var(--primary) / 0.45)',
      },
      transitionTimingFunction: {
        'out-expo': 'var(--ease-out-expo)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          // `none` et non `translateY(0)` : un transform restant décalerait les éléments `fixed` enfants.
          '100%': { opacity: '1', transform: 'none' },
        },
        appear: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.3s var(--ease-out-expo) both',
        // Squelettes : rien pendant 150 ms, pour ne pas clignoter quand la réponse est rapide.
        appear: 'appear 0.2s ease-out 0.15s both',
        'slide-up': 'slide-up 0.55s var(--ease-out-expo) both',
      },
    },
  },
  plugins: [],
}
