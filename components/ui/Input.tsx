import { InputHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  className?: string
}

export default function Input({ className, ...props }: InputProps) {
  return (
    <input
      {...props}
      className={`p-3 rounded-lg border border-gray-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent ${className}`}
    />
  )
}