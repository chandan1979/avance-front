import { extractRole, saveRole } from '../../shared/utils/permissions'
import { extractUser, getTokenExpiration, saveUser } from '../../shared/utils/session'
import { useEffect, useState } from 'react'
import './AuthPage.css'
import { authApi } from '../../shared/services/api'
import PasswordField from './components/PasswordField'
import ForgotPasswordView from './components/ForgotPasswordView'
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_PATTERN,
  REMEMBERED_EMAIL_KEY,
  emptyAuthForm,
  rememberedForm,
} from './auth.constants'
import { useToastState } from '../../shared/components/Toast/toastHooks'

function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState('signin')
  const [form, setForm] = useState(rememberedForm)
  const [errors, setErrors] = useState({})
  const [, setMessage] = useToastState('success')
  const [, setPageError] = useToastState('error')
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [rememberMe, setRememberMe] = useState(() => Boolean(localStorage.getItem(REMEMBERED_EMAIL_KEY)))

  const isRegister = mode === 'register'

  useEffect(() => {
    const controller = new AbortController()

    const checkAdminUser = async () => {
      try {
        const data = await authApi.checkAdminUser(controller.signal)
        const adminUserPresent = data.admin_user_present ?? data.data?.admin_user_present
        const adminUserCount = Number(data.admin_user_count ?? data.data?.admin_user_count)
        if (typeof adminUserPresent !== 'boolean' && !Number.isFinite(adminUserCount)) {
          throw new Error('The admin check returned an invalid response.')
        }
        const needsRegistration = typeof adminUserPresent === 'boolean' ? !adminUserPresent : adminUserCount === 0
        if (needsRegistration) setForm(emptyAuthForm)
        setMode(needsRegistration ? 'register' : 'signin')
      } catch (error) {
        if (error.name !== 'AbortError') {
          setPageError(`Unable to check admin account: ${error.message}`)
        }
      } finally {
        if (!controller.signal.aborted) setIsCheckingAdmin(false)
      }
    }

    checkAdminUser()
    return () => controller.abort()
  }, [setPageError])

  const updateField = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: '' }))
    setMessage('')
    setPageError('')
  }

  const validate = () => {
    const nextErrors = {}
    const name = form.fullName.trim()
    const email = form.email.trim()

    if (isRegister && !name) nextErrors.fullName = 'Full name is required.'
    else if (isRegister && name.length < 2) nextErrors.fullName = 'Enter at least 2 characters.'
    else if (isRegister && name.length > NAME_MAX_LENGTH) nextErrors.fullName = 'Full name cannot exceed 50 characters.'

    if (!email) nextErrors.email = 'Email is required.'
    else if (email.length > EMAIL_MAX_LENGTH) nextErrors.email = 'Email cannot exceed 50 characters.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = 'Enter a valid email address.'

    if (!form.password) nextErrors.password = 'Password is required.'
    else if (!PASSWORD_PATTERN.test(form.password)) {
      nextErrors.password = 'Use 8+ characters with an uppercase letter, a number, and a special character.'
    }

    if (isRegister) {
      if (!form.confirmPassword) nextErrors.confirmPassword = 'Please confirm your password.'
      else if (form.confirmPassword !== form.password) nextErrors.confirmPassword = 'Passwords do not match.'
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!validate()) return

    const email = form.email.trim().toLowerCase()
    setIsSubmitting(true)
    setPageError('')
    setMessage('')

    try {
      if (isRegister) {
        await authApi.registerAdmin({
          name: form.fullName.trim(),
          email,
          password: form.password,
        })
        setMessage('Account created successfully. Sign in with your new account.')
        setMode('signin')
        setForm({ fullName: '', email, password: '', confirmPassword: '' })
        return
      }

      const data = await authApi.login({ email, password: form.password })
      const accessToken = data.access_token ?? data.token ?? data.data?.access_token ?? data.data?.token
      if (typeof accessToken !== 'string' || !accessToken.trim() || getTokenExpiration(accessToken) <= Date.now()) {
        throw new Error('The server did not return a valid access token.')
      }
      sessionStorage.setItem('access_token', accessToken)
      localStorage.removeItem('access_token')
      saveRole(extractRole(data, accessToken))
      saveUser(extractUser(data))
      if (rememberMe) {
        localStorage.setItem(REMEMBERED_EMAIL_KEY, email)
      } else {
        localStorage.removeItem(REMEMBERED_EMAIL_KEY)
      }
      onAuthenticated()
    } catch (error) {
      setPageError(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const switchMode = () => {
    setMode(isRegister ? 'signin' : 'register')
    setErrors({})
    setMessage('')
    setPageError('')
    setForm(isRegister ? rememberedForm() : emptyAuthForm)
  }

  if (mode === 'forgot') {
    return <ForgotPasswordView initialEmail={form.email} onBack={() => { setMode('signin'); setErrors({}); setMessage(''); setPageError('') }} />
  }

  if (isCheckingAdmin) {
    return (
      <main className="auth-page">
        <div className="auth-loader" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          Checking account setup...
        </div>
      </main>
    )
  }

  return (
    <main className="auth-page">
      <section className={`auth-card ${isRegister ? 'reference-register' : 'reference-login'}`} aria-labelledby="auth-title">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="brand-name">Overt Voice</span>
        </div>

        <header>
          <h1 id="auth-title">{isRegister ? 'Create your account' : 'Sign in to Overt Voice'}</h1>
          <p>{isRegister ? 'Set up your Overt Voice workspace account.' : 'Use your workspace account to continue.'}</p>
        </header>


        <form onSubmit={handleSubmit} noValidate>
          {isRegister && (
            <div className="field-group">
              <label htmlFor="fullName">
                Full Name <span className="required-mark" aria-hidden="true">*</span>
                <span className="sr-only"> (required)</span>
              </label>
              <input
                id="fullName"
                name="fullName"
                type="text"
                value={form.fullName}
                onChange={updateField}
                placeholder="Your name"
                autoComplete="name"
                maxLength={NAME_MAX_LENGTH}
                className={errors.fullName ? 'input-error' : ''}
                aria-invalid={Boolean(errors.fullName)}
                required
              />
              <div className="field-meta">
                {errors.fullName ? <span className="field-error">{errors.fullName}</span> : <span />}
                <span className={form.fullName.length === NAME_MAX_LENGTH ? 'limit-reached' : ''}>{form.fullName.length}/50</span>
              </div>
            </div>
          )}

          <div className="field-group">
            <label htmlFor="email">
              Work Email <span className="required-mark" aria-hidden="true">*</span>
              <span className="sr-only"> (required)</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              value={form.email}
              onChange={updateField}
              placeholder="you@company.com"
              autoComplete={isRegister ? 'off' : 'email'}
              maxLength={EMAIL_MAX_LENGTH}
              className={errors.email ? 'input-error' : ''}
              aria-invalid={Boolean(errors.email)}
              required
            />
            <div className="field-meta">
              {errors.email ? <span className="field-error">{errors.email}</span> : <span />}
              <span className={form.email.length === EMAIL_MAX_LENGTH ? 'limit-reached' : ''}>{form.email.length}/50</span>
            </div>
          </div>

          <PasswordField
            id="password"
            label="Password"
            value={form.password}
            onChange={updateField}
            error={errors.password}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            placeholder="At least 8 characters"
          />

          {!isRegister && (
            <div className="login-options">
              <label className="remember-option">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => {
                    const checked = event.target.checked
                    setRememberMe(checked)
                    if (!checked) {
                      localStorage.removeItem(REMEMBERED_EMAIL_KEY)
                    }
                  }}
                />
                <span>Remember my email</span>
              </label>
              <button type="button" className="forgot-button" onClick={() => { setMode('forgot'); setErrors({}); setMessage(''); setPageError('') }} disabled={isSubmitting}>
                Forgot Password?
              </button>
            </div>
          )}

          {isRegister && (
            <PasswordField
              id="confirmPassword"
              label="Confirm Password"
              value={form.confirmPassword}
              onChange={updateField}
              error={errors.confirmPassword}
              autoComplete="new-password"
              placeholder="Repeat your password"
            />
          )}

          <button className="submit-button" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Please wait...' : isRegister ? 'Create Account' : 'Sign In'}
          </button>
        </form>

        {isRegister && (
          <p className="switch-copy">
            Already have an account?{' '}
            <button type="button" onClick={switchMode}>Sign In</button>
          </p>
        )}
        {!isRegister && <p className="login-help-copy">Need an account? Ask your workspace administrator.</p>}
      </section>

    </main>
  )
}

export default AuthPage
