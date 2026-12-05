import { forwardRef, useId } from 'react'

export interface FormNumberProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
}

export const FormNumber = forwardRef<HTMLInputElement, FormNumberProps>(
  ({ label, error, required, className, id, ...props }, ref) => {
    const generatedId = useId()
    const inputId = id || generatedId
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <label htmlFor={inputId} className="form-label">
          {label} {required && <span className="required">*</span>}
        </label>
        <input
          type="number"
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={`form-input ${error ? 'error' : ''} ${className || ''}`}
          {...props}
        />
        {error && <span id={`${inputId}-error`} className="form-error">{error}</span>}
      </div>
    )
  }
)
FormNumber.displayName = 'FormNumber'

