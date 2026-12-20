import { useEffect } from 'react'
import { capturarUtmDesdeUrl } from '../lib/utm'

/** Conserva UTM de redes sociales al navegar por ContacNeed. */
export function UtmCapture() {
  useEffect(() => {
    capturarUtmDesdeUrl()
  }, [])
  return null
}
