import { useState, useEffect, type ChangeEvent, type FocusEvent } from 'react'
import Decimal from 'decimal.js-light'

export interface CurrencyInputProps {
  label: string
  value: number | string
  onChange: (value: string) => void
  error?: string
  required?: boolean
  className?: string
}

export function CurrencyInput({ label, value, onChange, error, required, className }: CurrencyInputProps) {
  const [displayValue, setDisplayValue] = useState('')

  const formatCurrency = (val: string | number) => {
    try {
      const dec = new Decimal(val)
      const num = Number(dec.toString())
      return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(num)
    } catch {
      return ''
    }
  }

  useEffect(() => {
    if (value !== '' && value != null && !isNaN(Number(value))) {
      setDisplayValue(formatCurrency(value))
    } else {
      setDisplayValue('')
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
        setDisplayValue(formatCurrency(dec.toString()))
      }
    } catch {
      if (value !== '' && value != null && !isNaN(Number(value))) {
        setDisplayValue(formatCurrency(value))
      } else {
        setDisplayValue('')
      }
    }
  }

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    // Strip everything except numbers and decimals while typing
    const val = e.target.value.replace(/[^\d.-]/g, '')
    setDisplayValue(val)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <label className="form-label">
        {label} {required && <span className="required">*</span>}
      </label>
      <input
        type="text"
        value={displayValue}
        onChange={handleChange}
        onBlur={handleBlur}
        placeholder="₹0.00"
        className={`form-input ${error ? 'error' : ''} ${className || ''}`}
        style={{ textAlign: 'right' }}
      />
      {error && <span className="form-error">{error}</span>}
    </div>
  )
}
