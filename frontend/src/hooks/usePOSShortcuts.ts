import { useEffect } from 'react'

export interface POSShortcutHandlers {
  onSearch?: () => void     // CTRL+K
  onCustomer?: () => void   // F2
  onProduct?: () => void    // F3
  onBarcode?: () => void    // F4
  onPayment?: () => void    // F5
  onDiscount?: () => void   // F6
  onHold?: () => void       // F7
  onRetrieve?: () => void   // F8
  onPrint?: () => void      // F9
  onEscape?: () => void     // ESC
}

export function usePOSShortcuts(handlers: POSShortcutHandlers) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      
      if (e.key === 'Escape') {
        handlers.onEscape?.()
        return
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        handlers.onSearch?.()
        return
      }

      // F-keys should be intercepted globally to prevent browser defaults
      switch (e.key) {
        case 'F2': e.preventDefault(); handlers.onCustomer?.(); break;
        case 'F3': e.preventDefault(); handlers.onProduct?.(); break;
        case 'F4': e.preventDefault(); handlers.onBarcode?.(); break;
        case 'F5': e.preventDefault(); handlers.onPayment?.(); break;
        case 'F6': e.preventDefault(); handlers.onDiscount?.(); break;
        case 'F7': e.preventDefault(); handlers.onHold?.(); break;
        case 'F8': e.preventDefault(); handlers.onRetrieve?.(); break;
        case 'F9': e.preventDefault(); handlers.onPrint?.(); break;
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handlers])
}
