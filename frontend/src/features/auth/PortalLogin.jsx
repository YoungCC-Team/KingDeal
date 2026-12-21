import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation } from 'react-router-dom'
import { z } from 'zod'
import { Button, Input } from '../../components/ui/controls'
import { ROLES } from '../../constants/commerce'
import { authenticateDemoUser } from '../../services/authService'
import { useCommerceStore } from '../../stores/useCommerceStore'
import { BackToCatalog } from './BackToCatalog'

const schema = z.object({
  identifier: z.string().trim().min(1, 'Masukkan username atau email.'),
  password: z.string().min(1, 'Masukkan kata sandi.'),
  remember: z.boolean(),
})

export function PortalLogin({ customer = false }) {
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
      const allowed =
        !customer ||
        (
          await authenticateDemoUser(
            useCommerceStore.getState().users,
            credentials,
          )
        )?.role === ROLES.CUSTOMER
      if (!allowed || !(await signIn(credentials)))
        setError('root', { message: 'Username, email, atau kata sandi salah.' })
    } catch {
      setError('root', {
        message: 'Login demo memerlukan localhost atau HTTPS.',
      })
    }
  }

  return (
    <section className="auth-form" aria-labelledby="login-title">
      {customer && <BackToCatalog />}
      <h1 id="login-title">
        {customer ? 'Masuk sebagai pembeli' : 'Selamat datang kembali'}
      </h1>
      <p>Masuk dengan akun demo KingDeal untuk melanjutkan.</p>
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
      <p className="auth-switch">
        Belum punya akun?{' '}
        <Link
          to={customer ? '/customer/register' : '/register'}
          state={customer ? location.state : undefined}
        >
          Daftar sekarang
        </Link>
      </p>
    </section>
  )
}
