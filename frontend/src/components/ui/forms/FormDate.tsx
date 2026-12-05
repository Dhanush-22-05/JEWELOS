import { forwardRef } from 'react'

export interface FormDateProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
}

export const FormDate = forwardRef<HTMLInputElement, FormDateProps>(
  ({ label, error, required, className, ...props }, ref) => {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <label className="form-label">
          {label} {required && <span className="required">*</span>}
        </label>
        <input
          type="date"
          ref={ref}
          required={required}
          className={`form-input ${error ? 'error' : ''} ${className || ''}`}
          {...props}
        />
        {error && <span className="form-error">{error}</span>}
      </div>
    )
  }
)
FormDate.displayName = 'FormDate'

