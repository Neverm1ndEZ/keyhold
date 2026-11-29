'use client'

import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Dark mode without a library.
 *
 * next-themes renders its no-flash script inside a React component, which
 * React 19 warns about ("scripts inside React components are never executed
 * when rendering on the client") and offers no flag to disable. The script
 * belongs in the server-rendered <head> anyway — see app/layout.tsx — which
 * leaves this toggle with nothing to do but flip a class and remember it.
 */
export function ThemeToggle() {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle dark mode"
      onClick={() => {
        const root = document.documentElement
        const dark = !root.classList.contains('dark')
        root.classList.toggle('dark', dark)
        root.style.colorScheme = dark ? 'dark' : 'light'
        try {
          localStorage.setItem('theme', dark ? 'dark' : 'light')
        } catch {
          // Private browsing or blocked storage: the toggle still works for
          // this page, it just will not be remembered.
        }
      }}
    >
      <Sun className="size-4 dark:hidden" />
      <Moon className="hidden size-4 dark:block" />
    </Button>
  )
}
