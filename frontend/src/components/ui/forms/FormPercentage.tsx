import { forwardRef } from 'react'

export interface FormPercentageProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
}

export const FormPercentage = forwardRef<HTMLInputElement, FormPercentageProps>(
  ({ label, error, required, className, ...props }, ref) => {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <label className="form-label">
          {label} {required && <span className="required">*</span>}
        </label>
        <div style={{ position: 'relative' }}>
          <input
            type="number"
            step="0.01"
            ref={ref}
            required={required}
            className={`form-input ${error ? 'error' : ''} ${className || ''}`}
            style={{ paddingRight: 30 }}
            {...props}
          />
          <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)', fontSize: 13, pointerEvents: 'none' }}>
            %
          </span>
        </div>
        {error && <span className="form-error">{error}</span>}
      </div>
    )
  }
)
FormPercentage.displayName = 'FormPercentage'

