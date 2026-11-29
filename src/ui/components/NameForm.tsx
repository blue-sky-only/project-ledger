import { useState } from 'react'

/**
 * 名称录入表单。
 *
 * 用于新建工程、新建路线、新建节点。
 * 名称必填，去除首尾空格后为空时报「标题不能为空」。
 */
export interface NameFormProps {
  /** 表单标题，如「工程名称」 */
  label: string
  /** 提交按钮文案，如「创建工程」 */
  submitLabel: string
  onSubmit: (name: string) => { ok: boolean; error?: string }
  onCancel: () => void
}

export function NameForm({ label, submitLabel, onSubmit, onCancel }: NameFormProps) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const inputId = `name-form-${label}`

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const result = onSubmit(name)
    if (!result.ok) {
      setError(result.error ?? '标题不能为空')
      return
    }
    setError(null)
    setName('')
  }

  return (
    <form className="name-form" onSubmit={handleSubmit}>
      <label className="name-form__label" htmlFor={inputId}>
        {label}
      </label>
      <input
        id={inputId}
        className="name-form__input"
        type="text"
        value={name}
        onChange={(event) => {
          setName(event.target.value)
          setError(null)
        }}
        aria-invalid={error !== null}
        aria-describedby={error ? `${inputId}-error` : undefined}
      />
      {error ? (
        <p className="name-form__error" id={`${inputId}-error`}>
          {error}
        </p>
      ) : null}
      <div className="name-form__actions">
        <button type="button" className="button" onClick={onCancel}>
          取消
        </button>
        <button type="submit" className="button button--primary">
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
