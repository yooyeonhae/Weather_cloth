import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger'
  /** 'kid' — 아이가 누르는 버튼. 더 크고 글씨도 크다. */
  size?: 'parent' | 'kid'
  children: ReactNode
}

export function Button({ variant = 'primary', size = 'parent', className, children, ...rest }: ButtonProps) {
  const classes = ['btn', `btn--${variant}`, `btn--${size}`, className].filter(Boolean).join(' ')
  return (
    <button className={classes} {...rest}>
      {children}
    </button>
  )
}
