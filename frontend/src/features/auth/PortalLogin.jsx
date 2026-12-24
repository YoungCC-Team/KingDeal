import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Eye, EyeOff, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation } from 'react-router-dom'
import { z } from 'zod'
import { Button, Input } from '../../components/ui/controls'
import { useCommerceStore } from '../../stores/useCommerceStore'

const schema = z.object({
  identifier: z.string().trim().min(1, 'Masukkan username atau email.'),
  password: z.string().min(1, 'Masukkan kata sandi.'),
  remember: z.boolean(),
})

export function PortalLogin({ allowRegistration = true }) {
  const [visible, setVisible] = useState(false)
  const location = useLocation()
  const signIn = useCommerceStore((state) => state.signInPortal)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      identifier: location.state?.identifier ?? '',
      password: '',
      remember: false,
    },
  })

  async function enterPortal(credentials) {
    try {
      if (!(await signIn(credentials)))
        setError('root', { message: 'Username, email, atau kata sandi salah.' })
    } catch {
      setError('root', {
        message: allowRegistration
          ? 'Gunakan koneksi HTTPS atau localhost untuk masuk.'
          : 'Login demo memerlukan localhost atau HTTPS.',
      })
    }
  }

  return (
    <section className="auth-form" aria-labelledby="login-title">
      <h1
        id="login-title"
        className={allowRegistration ? undefined : 'admin-page-title'}
      >
        Selamat datang kembali
      </h1>
      <p>
        {allowRegistration
          ? 'Masuk dengan akun KingDeal untuk melanjutkan.'
          : 'Masuk dengan akun demo KingDeal untuk melanjutkan.'}
      </p>
      <form
        className="auth-fields"
        onSubmit={handleSubmit(enterPortal)}
        noValidate
      >
        <Input
          id="portal-username"
          label="Username atau email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.identifier?.message}
          trailingControl={
            <UserRound
              size={18}
              className="auth-input-icon"
              aria-hidden="true"
            />
          }
          {...register('identifier')}
        />
        <Input
          id="portal-code"
          label="Kata sandi"
          type={visible ? 'text' : 'password'}
          autoComplete="current-password"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.password?.message}
          trailingControl={
            <button
              className="code-visibility"
              type="button"
              aria-controls="portal-code"
              aria-label={
                visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
              }
              onClick={() => setVisible((value) => !value)}
            >
              {visible ? (
                <EyeOff size={18} aria-hidden="true" />
              ) : (
                <Eye size={18} aria-hidden="true" />
              )}
            </button>
          }
          {...register('password')}
        />
        <label className="auth-checkbox">
          <input type="checkbox" {...register('remember')} /> Ingat saya
        </label>
        {errors.root && (
          <p role="alert" className="field-error">
            {errors.root.message}
          </p>
        )}
        <Button
          type="submit"
          variant="gold"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
        >
          Masuk <ArrowRight size={17} aria-hidden="true" />
        </Button>
      </form>
      {allowRegistration && (
        <p className="auth-switch">
          Belum punya akun?{' '}
          <Link to="/register" state={location.state}>
            Daftar sekarang
          </Link>
        </p>
      )}
    </section>
  )
}
