import { forwardRef, useId } from 'react'

export interface FormSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  error?: string
  options: { label: string; value: string | number }[]
}

export const FormSelect = forwardRef<HTMLSelectElement, FormSelectProps>(
  ({ label, error, required, options, className, id, ...props }, ref) => {
    const generatedId = useId()
    const selectId = id || generatedId
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <label htmlFor={selectId} className="form-label">
          {label} {required && <span className="required">*</span>}
        </label>
        <select
          ref={ref}
          id={selectId}
          required={required}
          aria-invalid={!!error}
          aria-describedby={error ? `${selectId}-error` : undefined}
          className={`form-input ${error ? 'error' : ''} ${className || ''}`}
          style={{ appearance: 'auto', paddingRight: 24 }}
          {...props}
        >
          <option value="" disabled hidden>Select an option</option>
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        {error && <span id={`${selectId}-error`} className="form-error">{error}</span>}
      </div>
    )
  }
)
FormSelect.displayName = 'FormSelect'

