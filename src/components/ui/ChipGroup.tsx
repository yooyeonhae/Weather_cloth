export interface ChipOption<T extends string> {
  value: T
  label: string
  emoji?: string
}

interface SingleProps<T extends string> {
  legend: string
  options: readonly ChipOption<T>[]
  value: T | null
  onChange: (value: T) => void
  required?: boolean
}

/** 한 개만 고르는 칩 그룹. 드롭다운 대신 칩을 쓰는 이유는 터치 한 번으로 끝내기 위함. */
export function ChipGroup<T extends string>({ legend, options, value, onChange, required }: SingleProps<T>) {
  return (
    <fieldset className="chips">
      <legend className="chips__legend">
        {legend}
        {required && <span aria-hidden="true"> *</span>}
      </legend>
      <div className="chips__list">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`chip ${value === option.value ? 'chip--on' : ''}`}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.emoji && <span className="chip__emoji">{option.emoji}</span>}
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

interface MultiProps<T extends string> {
  legend: string
  options: readonly ChipOption<T>[]
  values: readonly T[]
  onChange: (values: T[]) => void
  required?: boolean
}

/** 여러 개 고르는 칩 그룹 (계절처럼 봄·가을 둘 다 해당되는 경우). */
export function MultiChipGroup<T extends string>({ legend, options, values, onChange, required }: MultiProps<T>) {
  return (
    <fieldset className="chips">
      <legend className="chips__legend">
        {legend}
        {required && <span aria-hidden="true"> *</span>}
      </legend>
      <div className="chips__list">
        {options.map((option) => {
          const on = values.includes(option.value)
          return (
            <button
              key={option.value}
              type="button"
              className={`chip ${on ? 'chip--on' : ''}`}
              aria-pressed={on}
              onClick={() => onChange(on ? values.filter((v) => v !== option.value) : [...values, option.value])}
            >
              {option.emoji && <span className="chip__emoji">{option.emoji}</span>}
              {option.label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
