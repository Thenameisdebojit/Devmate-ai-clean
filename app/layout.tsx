import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { Toaster } from 'react-hot-toast'
import ThemeProvider from './components/ThemeProvider'
import Providers from './components/Providers'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Devmate AI',
  description: 'AI-powered workspace for developers with chat, projects, and code tools',
  icons: {
    icon: [
      { url: '/devmate-app-icon.svg', type: 'image/svg+xml' },
      { url: '/icon.svg', rel: 'shortcut icon' },
    ],
    shortcut: '/icon.svg',
    apple: '/devmate-app-icon.svg',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <Providers>
          <ThemeProvider>
            {children}
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 3000,
                style: {
                  background: '#363636',
                  color: '#fff',
                },
              }}
            />
          </ThemeProvider>
        </Providers>
      </body>
    </html>
  )
}
