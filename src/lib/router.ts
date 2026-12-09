import { useEffect, useState } from 'react'

/** Tiny hash router: #/invoices/abc → ['invoices', 'abc'] */
export function useRoute(): string[] {
  const [hash, setHash] = useState(() => location.hash)
  useEffect(() => {
    const on = () => {
      setHash(location.hash)
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean)
}

export const navigate = (path: string) => {
  location.hash = '/' + path.replace(/^\//, '')
}

export const href = (path: string) => '#/' + path.replace(/^\//, '')
