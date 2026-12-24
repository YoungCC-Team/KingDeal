import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button, Input } from '../../components/ui/controls'
import { registrationSchema } from '../../services/authService'
import { useCommerceStore } from '../../stores/useCommerceStore'

const fields = [
  ['username', 'Nama pengguna', 'text', 'off'],
  ['email', 'Email', 'email', 'off'],
  ['phone', 'Nomor WhatsApp', 'tel', 'off'],
  ['password', 'Kata sandi', 'password', 'new-password'],
  ['confirmation', 'Konfirmasi kata sandi', 'password', 'new-password'],
]

export function CustomerRegister() {
  const [visiblePasswords, setVisiblePasswords] = useState({})
  const navigate = useNavigate()
  const { state } = useLocation()
  const registerCustomer = useCommerceStore((state) => state.registerCustomer)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      username: '',
      email: '',
      phone: '',
      password: '',
      confirmation: '',
      agreement: false,
    },
  })

  async function createAccount(payload) {
    try {
      const result = await registerCustomer(payload)
      if (result.error) {
        setError(
          result.field ?? 'root',
          { message: result.error },
          { shouldFocus: Boolean(result.field) },
        )
        return
      }
      toast.success('Akun pelanggan berhasil dibuat. Silakan masuk.')
      navigate('/login', {
        replace: true,
        state: { ...state, identifier: result.user.username },
      })
    } catch {
      setError('root', {
        message: 'Pendaftaran memerlukan koneksi HTTPS atau localhost.',
      })
    }
  }

  return (
    <section className="auth-form" aria-labelledby="register-title">
      <h1 id="register-title">Daftar akun pelanggan</h1>
      <p>Isi data fiktif dan buat kata sandi untuk akun KingDeal.</p>
      <form
        className="auth-fields"
        onSubmit={handleSubmit(createAccount)}
        noValidate
      >
        <div className="auth-register-grid">
          {fields.map(([name, label, type, autoComplete]) => {
            const id = 'register-' + name
            const isPassword = type === 'password'
            const visible = visiblePasswords[name]
            const Icon = visible ? EyeOff : Eye
            const preserveTyping = name === 'username' || isPassword

            return (
              <Input
                key={name}
                id={id}
                label={label}
                type={isPassword && visible ? 'text' : type}
                autoComplete={autoComplete}
                autoCapitalize={preserveTyping ? 'none' : undefined}
                spellCheck={preserveTyping ? false : undefined}
                error={errors[name]?.message}
                trailingControl={
                  isPassword ? (
                    <button
                      className="code-visibility"
                      type="button"
                      aria-controls={id}
                      aria-label={
                        (visible ? 'Sembunyikan ' : 'Tampilkan ') +
                        label.toLowerCase()
                      }
                      onClick={() =>
                        setVisiblePasswords((current) => ({
                          ...current,
                          [name]: !current[name],
                        }))
                      }
                    >
                      <Icon size={18} aria-hidden="true" />
                    </button>
                  ) : undefined
                }
                {...register(name)}
              />
            )
          })}
        </div>
        <details className="auth-terms">
          <summary>Syarat dan ketentuan</summary>
          <p>
            Gunakan identitas fiktif. Akun dan data pesanan disimpan di browser
            ini.
          </p>
        </details>
        <label className="auth-checkbox">
          <input
            type="checkbox"
            aria-invalid={errors.agreement ? true : undefined}
            aria-describedby={errors.agreement ? 'agreement-error' : undefined}
            {...register('agreement')}
          />
          Saya menyetujui syarat dan ketentuan.
        </label>
        {errors.agreement && (
          <p id="agreement-error" className="field-error">
            {errors.agreement.message}
          </p>
        )}
        {errors.root && (
          <p role="alert" className="field-error">
            {errors.root.message}
          </p>
        )}
        <Button type="submit" variant="gold" disabled={isSubmitting}>
          Daftar
        </Button>
      </form>
      <p className="auth-switch">
        Sudah punya akun?{' '}
        <Link to="/login" state={state}>
          Masuk
        </Link>
      </p>
    </section>
  )
}
