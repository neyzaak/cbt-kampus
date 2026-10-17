import type { Config } from 'tailwindcss'

/**
 * CBT Kampus — Academic Assessment Workspace (MD3-inspired).
 * Sumber token: design-reference/design.md + tailwind config code.html
 * referensi (diport 1:1 agar kelas HTML referensi langsung valid).
 */
const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // ── Token semantik (dipakai primitif shadcn/ui) ──
        background: '#faf8ff',
        foreground: '#131b2e',
        card: { DEFAULT: '#ffffff', foreground: '#131b2e' },
        popover: { DEFAULT: '#ffffff', foreground: '#131b2e' },
        primary: { DEFAULT: '#0037b0', foreground: '#ffffff' },
        secondary: { DEFAULT: '#006a63', foreground: '#ffffff' },
        muted: { DEFAULT: '#f2f3ff', foreground: '#434655' },
        accent: { DEFAULT: '#eaedff', foreground: '#131b2e' },
        destructive: { DEFAULT: '#ba1a1a', foreground: '#ffffff' },
        border: '#e2e8f0',
        input: '#cbd5e1',
        ring: '#1d4ed8',
        danger: '#dc2626',
        warning: '#d97706',

        // ── Palet MD3 referensi (1:1 dengan code.html) ──
        'on-background': '#131b2e',
        'on-surface': '#131b2e',
        'on-surface-variant': '#434655',
        surface: '#faf8ff',
        'surface-dim': '#d2d9f4',
        'surface-bright': '#faf8ff',
        'surface-variant': '#dae2fd',
        'surface-container-lowest': '#ffffff',
        'surface-container-low': '#f2f3ff',
        'surface-container': '#eaedff',
        'surface-container-high': '#e2e7ff',
        'surface-container-highest': '#dae2fd',
        'surface-tint': '#2151da',
        outline: '#747686',
        'outline-variant': '#c4c5d7',
        'inverse-surface': '#283044',
        'inverse-on-surface': '#eef0ff',
        'inverse-primary': '#b7c4ff',
        'primary-container': '#1d4ed8',
        'on-primary-container': '#cad3ff',
        'primary-fixed': '#dce1ff',
        'primary-fixed-dim': '#b7c4ff',
        'on-primary-fixed': '#001551',
        'on-primary-fixed-variant': '#0039b5',
        'secondary-container': '#99efe5',
        'on-secondary-container': '#006f67',
        'secondary-fixed': '#9cf2e8',
        'secondary-fixed-dim': '#80d5cb',
        'on-secondary-fixed': '#00201d',
        'on-secondary-fixed-variant': '#00504a',
        tertiary: { DEFAULT: '#6b3700', foreground: '#ffffff' },
        'tertiary-container': '#8d4b00',
        'on-tertiary-container': '#ffcba3',
        'tertiary-fixed': '#ffdcc3',
        'tertiary-fixed-dim': '#ffb77d',
        'on-tertiary-fixed': '#2f1500',
        'on-tertiary-fixed-variant': '#6e3900',
        error: { DEFAULT: '#ba1a1a', foreground: '#ffffff' },
        'error-container': '#ffdad6',
        'on-error-container': '#93000a',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      // Skala tipografi referensi: dipakai sebagai utilitas tunggal,
      // mis. `text-headline-lg` (bawa lineHeight + weight + tracking).
      fontSize: {
        'display-lg': ['36px', { lineHeight: '44px', letterSpacing: '-0.02em', fontWeight: '700' }],
        'display-md': ['28px', { lineHeight: '36px', letterSpacing: '-0.01em', fontWeight: '700' }],
        'headline-lg': ['28px', { lineHeight: '36px', letterSpacing: '-0.01em', fontWeight: '600' }],
        'headline-md': ['20px', { lineHeight: '28px', letterSpacing: '-0.005em', fontWeight: '600' }],
        'title-lg': ['18px', { lineHeight: '26px', fontWeight: '600' }],
        'title-md': ['16px', { lineHeight: '24px', fontWeight: '600' }],
        'body-lg': ['18px', { lineHeight: '28px' }],
        'body-md': ['15px', { lineHeight: '24px' }],
        'body-sm': ['13px', { lineHeight: '20px', letterSpacing: '0.01em' }],
        'label-lg': ['14px', { lineHeight: '20px', letterSpacing: '0.01em', fontWeight: '600' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.02em', fontWeight: '500' }],
        'label-sm': ['11px', { lineHeight: '14px', letterSpacing: '0.03em', fontWeight: '600' }],
      },
      borderRadius: {
        sm: '0.125rem',
        DEFAULT: '0.25rem',
        md: '0.375rem',
        lg: '0.5rem',
        xl: '0.75rem',
        '2xl': '1rem',
        full: '9999px',
      },
      spacing: {
        'space-xs': '0.25rem',
        'space-sm': '0.5rem',
        'space-md': '1rem',
        'space-lg': '1.5rem',
        'space-xl': '2rem',
        gutter: '1.5rem',
        'gutter-mobile': '1rem',
        margin: '2rem',
        'margin-mobile': '1rem',
      },
      boxShadow: {
        // 4 level elevation dari design.md §Elevation
        'elev-1': '0 1px 3px 0 rgba(15, 23, 42, 0.05), 0 1px 2px -1px rgba(15, 23, 42, 0.04)',
        'elev-2': '0 4px 6px -1px rgba(15, 23, 42, 0.07), 0 2px 4px -2px rgba(15, 23, 42, 0.05)',
        'elev-3': '0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -4px rgba(15, 23, 42, 0.04)',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
}

export default config
