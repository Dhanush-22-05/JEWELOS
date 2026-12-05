import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

type Theme = 'dark' | 'light' | 'system'

type ThemeProviderProps = {
  children: ReactNode
  defaultTheme?: Theme
  storageKey?: string
}

type ThemeProviderState = {
  theme: Theme
  setTheme: (theme: Theme) => void
}

const initialState: ThemeProviderState = {
  theme: 'light',
  setTheme: () => null,
}

const ThemeProviderContext = createContext<ThemeProviderState>(initialState)

export function ThemeProvider({
  children,
  defaultTheme = 'light',
  storageKey = 'jewelos-ui-theme',
  ...props
}: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(
    () => {
      const storedTheme = localStorage.getItem(storageKey)
      return storedTheme === 'dark' || storedTheme === 'light' || storedTheme === 'system'
        ? storedTheme
        : defaultTheme
    }
  )

  useEffect(() => {
    const root = window.document.documentElement
    const hasMatchMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    const systemTheme = hasMatchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null
    const applyTheme = () => {
      const isDark = systemTheme ? systemTheme.matches : false
      const resolvedTheme = theme === 'system' ? (isDark ? 'dark' : 'light') : theme
      root.classList.remove('light', 'dark')
      root.classList.add(resolvedTheme)
    }
    applyTheme()

    if (theme !== 'system' || !systemTheme) return
    systemTheme.addEventListener?.('change', applyTheme)
    return () => systemTheme.removeEventListener?.('change', applyTheme)
  }, [theme])

  const value = {
    theme,
    setTheme: (theme: Theme) => {
      localStorage.setItem(storageKey, theme)
      setTheme(theme)
    },
  }

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  )
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext)

  if (context === undefined)
    throw new Error('useTheme must be used within a ThemeProvider')

  return context
}
