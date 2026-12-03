import { cn } from '@/lib/utils'
import { InputHTMLAttributes, forwardRef, useId } from 'react'
import { Field } from '@/components/ui/field'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  hint?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, hint, id, type, spellCheck, ...props }, ref) => {
    const generatedId = useId()
    const inputId = id ?? `input-${generatedId}`
    const describedBy = [error ? `${inputId}-error` : null, hint && !error ? `${inputId}-hint` : null]
      .filter(Boolean)
      .join(' ') || undefined

    return (
      <Field id={inputId} label={label} hint={hint} error={error}>
        <input
          id={inputId}
          type={type}
          spellCheck={spellCheck ?? (type === 'email' ? false : undefined)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'flex h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm',
            'file:border-0 file:bg-transparent file:text-sm file:font-medium',
            'placeholder:text-muted-foreground',
            'hover:border-foreground/60',
            'transition-[border-color,box-shadow] duration-200 ease-out-expo',
            'focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
            'disabled:cursor-not-allowed disabled:opacity-50',
            error && 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive',
            className
          )}
          ref={ref}
          {...props}
        />
      </Field>
    )
  }
)

Input.displayName = 'Input'
