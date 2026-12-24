import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import { Button } from './controls'

export function Dialog({
  title,
  titleClassName,
  onClose,
  onKeyDown,
  children,
  className = '',
}) {
  const titleId = useId()
  const dialog = useRef(null)

  useEffect(() => {
    const trigger = document.activeElement
    const element = dialog.current
    element.showModal()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className={'dialog ' + className}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="dialog-heading">
        <h2 id={titleId} className={titleClassName}>
          {title}
        </h2>
        <Button variant="quiet" onClick={onClose} aria-label="Tutup dialog">
          <X size={19} />
        </Button>
      </div>
      {children}
    </dialog>
  )
}

export function ConfirmationDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{description}</p>
      <div className="dialog-actions">
        <Button variant="secondary" onClick={onClose}>
          Batal
        </Button>
        <Button onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </Dialog>
  )
}
