import { useState } from 'react'
import { authApi } from '../../../shared/services/api'
import PasswordField from './PasswordField'
import { EMAIL_MAX_LENGTH, PASSWORD_PATTERN } from '../auth.constants'
import { useToastState } from '../../../shared/components/Toast/toastHooks'
import '../AuthPage.css'

export function PasswordResetFlow({ initialEmail = '', onBack, onDone, backLabel = '← Back to Sign In', doneLabel = 'Back to Sign In', mode = 'forgot' }) {
  const [step, setStep] = useState('email')
  const [values, setValues] = useState({ email: initialEmail, otp: '', newPassword: '', confirmPassword: '' })
  const [errors, setErrors] = useState({})
  const [, setRequestError] = useToastState('error')
  const [, setRequestMessage] = useToastState('success')
  const [isSendingOtp, setIsSendingOtp] = useState(false)

  const updateValue = (event) => {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: name === 'otp' ? value.replace(/\D/g, '').slice(0, 4) : value }))
    setErrors((current) => ({ ...current, [name]: '' }))
    setRequestError('')
    setRequestMessage('')
  }

  const handleResendOtp = async () => {
    setIsSendingOtp(true)
    setRequestError('')
    setRequestMessage('')
    try {
      const data = await authApi.forgotPassword(values.email.trim().toLowerCase())
      setValues((current) => ({ ...current, otp: '' }))
      setRequestMessage(data.message || 'A new OTP has been sent to your email.')
    } catch (error) {
      setRequestError(error.message)
    } finally {
      setIsSendingOtp(false)
    }
  }

  const handleForgotSubmit = async (event) => {
    event.preventDefault()
    const email = values.email.trim()

    if (step === 'email') {
      if (!email) return setErrors({ email: 'Email is required.' })
      if (email.length > EMAIL_MAX_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return setErrors({ email: 'Enter a valid email address.' })
      }
      setErrors({})
      setRequestError('')
      setIsSendingOtp(true)
      try {
        const data = await authApi.forgotPassword(email)
        setRequestMessage(data.message || 'OTP sent successfully to your email.')
        setStep('otp')
      } catch (error) {
        setRequestError(error.message)
      } finally {
        setIsSendingOtp(false)
      }
      return
    }

    if (step === 'otp') {
      if (!/^\d{4}$/.test(values.otp)) return setErrors({ otp: 'Enter the 4-digit OTP.' })
      setErrors({})
      setStep('reset')
      return
    }

    const nextErrors = {}
    if (!values.newPassword) nextErrors.newPassword = 'New password is required.'
    else if (!PASSWORD_PATTERN.test(values.newPassword)) nextErrors.newPassword = 'Use 8+ characters with an uppercase letter, a number, and a special character.'
    if (!values.confirmPassword) nextErrors.confirmPassword = 'Please confirm your password.'
    else if (values.confirmPassword !== values.newPassword) nextErrors.confirmPassword = 'Passwords do not match.'
    if (Object.keys(nextErrors).length) return setErrors(nextErrors)
    setErrors({})
    setRequestError('')
    setIsSendingOtp(true)
    try {
      const data = await authApi.resetPassword({
        email: values.email.trim().toLowerCase(),
        otp: values.otp,
        newPassword: values.newPassword,
      })
      setRequestMessage(data.message || 'Your password has been reset successfully.')
      setStep('complete')
    } catch (error) {
      setRequestError(error.message)
    } finally {
      setIsSendingOtp(false)
    }
  }

  const isChange = mode === 'change'
  const titles = {
    email: [isChange ? 'Change password' : 'Forgot password?', 'Enter your registered email to receive a verification code.'],
    otp: ['Verify your email', `We sent a 4-digit OTP to ${values.email}.`],
    reset: ['Create new password', 'Choose a strong password for your account.'],
    complete: ['Password updated', 'Your password has been reset successfully.'],
  }

  return (
    <div className="reset-flow">
      <div className="reset-steps" aria-hidden="true">
        {['email', 'otp', 'reset'].map((name, index) => (
          <span key={name} className={['email', 'otp', 'reset', 'complete'].indexOf(step) >= index ? 'active' : ''} />
        ))}
      </div>
      <header>
        <h1 id="forgot-title">{titles[step][0]}</h1>
        <p>{titles[step][1]}</p>
      </header>

      {step === 'complete' ? (
        <div className="reset-complete">
          <span className="complete-icon" aria-hidden="true">✓</span>
          <button className="submit-button" type="button" onClick={onDone || onBack}>{doneLabel}</button>
        </div>
      ) : (
        <form onSubmit={handleForgotSubmit} noValidate>
          {step === 'email' && (
            <div className="field-group">
              <label htmlFor="resetEmail">Email</label>
              <input id="resetEmail" name="email" type="email" value={values.email} onChange={updateValue} placeholder="name@bank.com" maxLength={EMAIL_MAX_LENGTH} className={errors.email ? 'input-error' : ''} autoComplete="email" />
              {errors.email && <span className="field-error">{errors.email}</span>}
            </div>
          )}
          {step === 'otp' && (
            <div className="field-group">
              <label htmlFor="otp">Verification Code</label>
              <input id="otp" name="otp" className={`otp-input ${errors.otp ? 'input-error' : ''}`} type="text" inputMode="numeric" value={values.otp} onChange={updateValue} placeholder="• • • •" autoComplete="one-time-code" autoFocus />
              {errors.otp && <span className="field-error">{errors.otp}</span>}
              <p className="resend-copy">Didn't receive the code? <button type="button" onClick={handleResendOtp} disabled={isSendingOtp}>{isSendingOtp ? 'Sending...' : 'Resend OTP'}</button></p>
            </div>
          )}
          {step === 'reset' && (
            <>
              <PasswordField id="newPassword" label="New Password" value={values.newPassword} onChange={updateValue} error={errors.newPassword} autoComplete="new-password" placeholder="Enter new password" />
              <PasswordField id="confirmPassword" label="Confirm Password" value={values.confirmPassword} onChange={updateValue} error={errors.confirmPassword} autoComplete="new-password" placeholder="Confirm new password" />
            </>
          )}
          <button className="submit-button" type="submit" disabled={isSendingOtp}>{isSendingOtp ? (step === 'reset' ? 'Resetting Password...' : 'Sending OTP...') : step === 'email' ? 'Send OTP' : step === 'otp' ? 'Verify OTP' : 'Reset Password'}</button>
        </form>
      )}

      {step !== 'complete' && <button className="back-to-login" type="button" onClick={onBack}>{backLabel}</button>}
    </div>
  )
}

function ForgotPasswordView({ initialEmail, onBack }) {
  return (
    <main className="auth-page">
      <section className="auth-card forgot-card" aria-labelledby="forgot-title">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>
        </div>
        <PasswordResetFlow initialEmail={initialEmail} onBack={onBack} />
      </section>
    </main>
  )
}

export default ForgotPasswordView
