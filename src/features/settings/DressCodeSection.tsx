import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { CATEGORY_EMOJI } from '@/features/closet/options'
import { useClothes } from '@/features/closet/queries'
import { CATEGORY_LABEL, WEEKDAY_LABEL } from '@/types/clothing'
import { useClearDressCode, useDressCodeSchedule, useSetDressCode } from './queries'

// 화면에는 월~일 순으로 보여주지만 저장은 JS Date.getDay() 규칙(0=일~6=토)을 그대로 쓴다.
const DISPLAY_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0]

/** 요일별 지정복(교복/체육복) 등록(PRD 6.1 7번). */
export function DressCodeSection({ childId }: { childId: string }) {
  const { data: schedule } = useDressCodeSchedule(childId)
  const { data: clothes } = useClothes(childId)
  const setDressCode = useSetDressCode(childId)
  const clearDressCode = useClearDressCode(childId)

  const [expandedWeekday, setExpandedWeekday] = useState<number | null>(null)

  const scheduleByWeekday = new Map((schedule ?? []).map((entry) => [entry.weekday, entry.clothingId]))
  const clothesById = new Map((clothes ?? []).map((item) => [item.id, item]))

  return (
    <section className="settings-section">
      <h2 className="settings-section__title">요일별 지정복</h2>
      <p className="field__hint">교복·체육복처럼 정해진 요일에 입는 옷을 등록해두면 그 요일 홈 화면에 먼저 보여줘요.</p>

      <ul className="dress-code-list">
        {DISPLAY_WEEKDAYS.map((weekday) => {
          const clothingId = scheduleByWeekday.get(weekday)
          const item = clothingId ? clothesById.get(clothingId) : undefined
          const expanded = expandedWeekday === weekday

          return (
            <li key={weekday} className="dress-code-list__item">
              <div className="dress-code-list__row">
                <span className="dress-code-list__day">{WEEKDAY_LABEL[weekday]}요일</span>
                <span className="dress-code-list__current">
                  {item ? `${CATEGORY_EMOJI[item.category]} ${CATEGORY_LABEL[item.category]}` : '지정 안 함'}
                </span>
                <Button type="button" variant="secondary" onClick={() => setExpandedWeekday(expanded ? null : weekday)}>
                  {expanded ? '닫기' : '선택'}
                </Button>
                {clothingId && (
                  <Button type="button" variant="danger" onClick={() => clearDressCode.mutate(weekday)}>
                    해제
                  </Button>
                )}
              </div>

              {expanded && (
                <ul className="closet-grid closet-grid--compact">
                  {(clothes ?? []).map((option) => (
                    <li key={option.id}>
                      <button
                        type="button"
                        className={`dress-code-pick ${clothingId === option.id ? 'dress-code-pick--on' : ''}`}
                        onClick={() => {
                          setDressCode.mutate({ weekday, clothingId: option.id })
                          setExpandedWeekday(null)
                        }}
                      >
                        {option.imageUrl ? (
                          <img className="closet-card__photo" src={option.imageUrl} alt={CATEGORY_LABEL[option.category]} />
                        ) : (
                          <div className="closet-card__photo closet-card__photo--missing" aria-hidden="true">
                            {CATEGORY_EMOJI[option.category]}
                          </div>
                        )}
                      </button>
                    </li>
                  ))}
                  {(clothes ?? []).length === 0 && <p className="field__hint">먼저 옷을 등록해주세요.</p>}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
