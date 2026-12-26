import { useEffect, useRef, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { X, type LucideIcon } from 'lucide-react'

export function IconButton({
  label,
  icon: Icon,
  size = 16,
  className = '',
  ...rest
}: {
  label: string
  icon: LucideIcon
  size?: number
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button title={label} aria-label={label} className={'icon-button ' + className} {...rest}>
      <Icon size={size} aria-hidden="true" />
    </button>
  )
}

export function Verb({ method }: { method: string }) {
  return <span className={'verb verb-' + method.toLowerCase()}>{method}</span>
}

export function useOutside(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
    }
  }, [onClose])
  return ref
}

export function Dialog({
  title,
  children,
  onClose,
  className = '',
}: {
  title: string
  children: ReactNode
  onClose: () => void
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={'dialog ' + className}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="dialog-body">
        <header className="dialog-head">
          <h2>{title}</h2>
          <IconButton label="Close dialog" icon={X} onClick={onClose} />
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function plural(n: number, unit: string) {
  return n.toLocaleString() + ' ' + unit + (n === 1 ? '' : 's')
}
