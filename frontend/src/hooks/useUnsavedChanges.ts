import { useEffect } from 'react'

/**
 * Hook to prompt the user before they leave a page with unsaved changes.
 * 
 * @param isDirty boolean indicating if the form has unsaved changes
 * @param message custom message (modern browsers often ignore this and show default)
 */
export function useUnsavedChanges(isDirty: boolean, message = 'You have unsaved changes. Are you sure you want to leave?') {
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault()
        e.returnValue = message
        return message
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [isDirty, message])
}
