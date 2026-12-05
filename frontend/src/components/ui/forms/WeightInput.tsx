import { useState, useEffect, type ChangeEvent, type FocusEvent } from 'react'
import Decimal from 'decimal.js-light'

export interface WeightInputProps {
  label: string
  value: number | string
  onChange: (value: string) => void
  error?: string
  required?: boolean
  className?: string
}

export function WeightInput({ label, value, onChange, error, required, className }: WeightInputProps) {
  const [displayValue, setDisplayValue] = useState('')

  useEffect(() => {
    try {
      if (value !== '' && value != null && !isNaN(Number(value))) {
        setDisplayValue(new Decimal(value).toFixed(3))
      } else {
        setDisplayValue('')
      }
    } catch {
      setDisplayValue(String(value))
    }
  }, [value])

  const handleBlur = (e: FocusEvent<HTMLInputElement>) => {
    try {
      const val = e.target.value.replace(/[^\d.-]/g, '')
      if (val === '') {
        onChange('')
        setDisplayValue('')
      } else {
        const dec = new Decimal(val)
        onChange(dec.toString())
        setDisplayValue(dec.toFixed(3))
      }
    } catch {
      // Invalid input fallback
      if (value !== '' && value != null && !isNaN(Number(value))) {
        setDisplayValue(new Decimal(value).toFixed(3))
      } else {
        setDisplayValue('')
      }
    }
  }

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    // Only allow digits, decimals, and minus sign while typing
    const val = e.target.value.replace(/[^\d.-]/g, '')
    setDisplayValue(val)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <label className="form-label">
        {label} {required && <span className="required">*</span>}
      </label>
      <div style={{ position: 'relative' }}>
        <input
          type="text"
          value={displayValue}
          onChange={handleChange}
          onBlur={handleBlur}
          placeholder="0.000"
          className={`form-input ${error ? 'error' : ''} ${className || ''}`}
          style={{ paddingRight: 30, textAlign: 'right' }}
        />
        <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)', fontSize: 13, pointerEvents: 'none' }}>
          g
        </span>
      </div>
      {error && <span className="form-error">{error}</span>}
    </div>
  )
}
