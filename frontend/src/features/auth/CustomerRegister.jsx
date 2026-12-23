import { zodResolver } from '@hookform/resolvers/zod'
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
        message: 'Registrasi demo memerlukan localhost atau HTTPS.',
      })
    }
  }

  return (
    <section className="auth-form" aria-labelledby="register-title">
      <h1 id="register-title">Daftar akun pelanggan</h1>
      <p>Isi data fiktif dan buat kata sandi khusus untuk demo ini.</p>
      <form
        className="auth-fields"
        onSubmit={handleSubmit(createAccount)}
        noValidate
      >
        <div className="auth-register-grid">
          {fields.map(([name, label, type, autoComplete]) => (
            <Input
              key={name}
              id={'register-' + name}
              label={label}
              type={type}
              autoComplete={autoComplete}
              autoCapitalize={name === 'username' ? 'none' : undefined}
              spellCheck={name === 'username' ? false : undefined}
              error={errors[name]?.message}
              {...register(name)}
            />
          ))}
        </div>
        <details className="auth-terms">
          <summary>Syarat dan ketentuan demo</summary>
          <p>
            Gunakan identitas fiktif. Pesanan dan pembayaran bersifat simulasi,
            dan akun disimpan di browser ini.
          </p>
        </details>
        <label className="auth-checkbox">
          <input
            type="checkbox"
            aria-invalid={errors.agreement ? true : undefined}
            aria-describedby={errors.agreement ? 'agreement-error' : undefined}
            {...register('agreement')}
          />
          Saya menyetujui syarat dan ketentuan demo.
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
