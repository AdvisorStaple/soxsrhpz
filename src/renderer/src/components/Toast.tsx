import { useEffect } from 'react'

export interface ToastState {
  message: string
  kind: 'info' | 'success' | 'error'
}

export function Toast({
  toast,
  onClose
}: {
  toast: ToastState | null
  onClose: () => void
}): React.JSX.Element | null {
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(onClose, 4500)
    return () => clearTimeout(t)
  }, [toast, onClose])

  if (!toast) return null
  return (
    <div className={`toast ${toast.kind}`} onClick={onClose}>
      {toast.message}
    </div>
  )
}
