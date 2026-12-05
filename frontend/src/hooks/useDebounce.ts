import { useState, useEffect } from 'react'

/**
 * Debounces a value so it only updates after the specified delay has passed
 * without any new changes. Useful for preventing excessive API calls while typing.
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value)
    }, delay)

    return () => {
      clearTimeout(handler)
    }
  }, [value, delay])

  return debouncedValue
}
