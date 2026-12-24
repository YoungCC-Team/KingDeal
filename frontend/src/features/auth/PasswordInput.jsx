import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { Input } from '../../components/ui/controls'

export function PasswordInput({ id, label, ...props }) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye

  return (
    <Input
      id={id}
      label={label}
      {...props}
      autoCapitalize="none"
      spellCheck={false}
      type={visible ? 'text' : 'password'}
      trailingControl={
        <button
          className="code-visibility"
          type="button"
          aria-controls={id}
          aria-label={
            (visible ? 'Sembunyikan ' : 'Tampilkan ') + label.toLowerCase()
          }
          onClick={() => setVisible((value) => !value)}
        >
          <Icon size={17} aria-hidden="true" />
        </button>
      }
    />
  )
}
