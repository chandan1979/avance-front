import { useState } from 'react'
import EyeIcon from './EyeIcon'

function PasswordField({ id, label, value, onChange, error, autoComplete, placeholder = 'Enter your password' }) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="field-group">
      <label htmlFor={id}>
        {label} <span className="required-mark" aria-hidden="true">*</span>
        <span className="sr-only"> (required)</span>
      </label>
      <div className={`password-wrap ${error ? 'has-error' : ''}`}>
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          required
        />
        <button
          className="visibility-button"
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          <EyeIcon hidden={visible} />
        </button>
      </div>
      {error && <span className="field-error" id={`${id}-error`}>{error}</span>}
    </div>
  )
}

export default PasswordField
