import './globals.css';
import type { Metadata } from 'next';
import { Toaster } from '@/components/ui/toaster';
import { ThemeProvider } from '@/components/theme/theme-provider';
import localFont from 'next/font/local';
import { cn } from '@/lib/utils';
import { CLINIC_NAME } from '@/lib/brand';

const montserrat = localFont({
  src: './fonts/montserrat.woff2',
  weight: '300 700',
  variable: '--font-sans',
  display: 'swap',
});

const cormorantGaramond = localFont({
  src: './fonts/cormorant-garamond.woff2',
  weight: '400 700',
  variable: '--font-serif',
  display: 'swap',
});

export const metadata: Metadata = {
  title: CLINIC_NAME,
  description: 'Experiencias gastronómicas en Cursalia',
  manifest: '/manifest.json',
  icons: {
    icon: '/favicon.ico',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <link rel="icon" href="/favicon.ico" />
      <head />
      <body
        suppressHydrationWarning
        className={cn(
          montserrat.variable,
          cormorantGaramond.variable,
          'min-h-screen bg-background antialiased font-sans',
        )}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
