/** 로컬 날짜를 Postgres `date` 컬럼용 'YYYY-MM-DD' 문자열로 만든다.
 *  toISOString()은 UTC로 변환해 자정 근처에 날짜가 하루 밀릴 수 있어 쓰지 않는다. */
export function toDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
