import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { useAddTodayPick } from '@/features/recommendation/queries'
import type { ClothingCategory, ClothingStatus } from '@/types/clothing'
import { SEASON_LABEL, THICKNESS_LABEL } from '@/types/clothing'
import { CATEGORY_OPTIONS, FILTER_OPTIONS, STATUS_OPTIONS } from './options'
import { useClothes, useDeleteClothing, useUpdateClothingStatus } from './queries'
import type { ClothingWithUrl } from './queries'

type Filter = ClothingCategory | 'all'

/**
 * 옷장 목록 (부모가 주로 보지만 아이도 볼 수 있어 사진 중심으로 구성).
 * `?pickForToday=1`로 들어오면 오늘 코디에 옷을 추가하는 선택 모드가 된다(PRD 6.1 3번).
 */
export function ClosetScreen({ childId, childNickname }: { childId: string; childNickname: string }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const pickMode = searchParams.get('pickForToday') === '1'

  const { data, isPending, isError } = useClothes(childId)
  const deleteClothing = useDeleteClothing(childId)
  const updateStatus = useUpdateClothingStatus(childId)
  const addTodayPick = useAddTodayPick(childId)

  const [selected, setSelected] = useState<Set<string>>(new Set())

  const items = data ?? []
  const visible = filter === 'all' ? items : items.filter((item) => item.category === filter)

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function handleAddSelected() {
    Promise.all([...selected].map((clothingId) => addTodayPick.mutateAsync(clothingId))).then(() => navigate('/'))
  }

  return (
    <main className="screen">
      <header className="screen__header">
        <h1 className="screen__title">{pickMode ? '오늘 코디에 추가할 옷 고르기' : `${childNickname}의 옷장`}</h1>
        {!pickMode && (
          <Link className="btn btn--primary btn--parent btn--link" to="/closet/new">
            + 옷 추가
          </Link>
        )}
      </header>

      <div className="chips chips--filter">
        <div className="chips__list">
          {FILTER_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`chip ${filter === option.value ? 'chip--on' : ''}`}
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
            >
              {option.emoji && <span className="chip__emoji">{option.emoji}</span>}
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {isPending && (
        <ul className="closet-grid">
          {[0, 1, 2, 3].map((n) => (
            <li key={n} className="closet-card closet-card--skeleton" aria-hidden="true" />
          ))}
        </ul>
      )}

      {isError && <p className="alert alert--error">옷장을 불러오지 못했습니다. 화면을 새로 열어주세요.</p>}

      {!isPending && !isError && visible.length === 0 && (
        <div className="empty">
          <p className="empty__title">{items.length === 0 ? '아직 등록된 옷이 없어요' : '이 종류의 옷이 없어요'}</p>
          <p className="empty__text">
            {items.length === 0
              ? '상의·하의·아우터·신발을 몇 개씩 등록하면 아침에 추천을 받을 수 있습니다.'
              : '다른 종류를 골라보거나 새로 등록해보세요.'}
          </p>
          {!pickMode && (
            <Link className="btn btn--primary btn--parent btn--link" to="/closet/new">
              옷 등록하기
            </Link>
          )}
        </div>
      )}

      {visible.length > 0 && (
        <ul className="closet-grid">
          {visible.map((item) =>
            pickMode ? (
              <SelectableClothingCard
                key={item.id}
                item={item}
                selected={selected.has(item.id)}
                onToggle={() => toggleSelected(item.id)}
              />
            ) : (
              <ClothingCard
                key={item.id}
                item={item}
                onDelete={() => {
                  if (window.confirm('이 옷을 옷장에서 지울까요? 사진도 함께 삭제됩니다.')) {
                    deleteClothing.mutate(item)
                  }
                }}
                onStatusChange={(status) => updateStatus.mutate({ clothingId: item.id, status })}
              />
            ),
          )}
        </ul>
      )}

      {deleteClothing.isError && <p className="alert alert--error">삭제하지 못했습니다. 다시 시도해주세요.</p>}

      {pickMode && (
        <div className="pick-bar">
          <Button type="button" disabled={selected.size === 0 || addTodayPick.isPending} onClick={handleAddSelected}>
            {addTodayPick.isPending ? '추가하는 중…' : `오늘 코디에 추가 (${selected.size})`}
          </Button>
        </div>
      )}
    </main>
  )
}

function ClothingCard({
  item,
  onDelete,
  onStatusChange,
}: {
  item: ClothingWithUrl
  onDelete: () => void
  onStatusChange: (status: ClothingStatus) => void
}) {
  const categoryLabel = CATEGORY_OPTIONS.find((option) => option.value === item.category)
  const altText = `${categoryLabel?.label ?? '옷'} · ${THICKNESS_LABEL[item.thickness]}`

  return (
    <li className="closet-card">
      {item.imageUrl ? (
        <img className="closet-card__photo" src={item.imageUrl} alt={altText} loading="lazy" />
      ) : (
        <div className="closet-card__photo closet-card__photo--missing" aria-label="사진을 불러올 수 없음">
          {categoryLabel?.emoji ?? '👕'}
        </div>
      )}

      <div className="closet-card__meta">
        <span className="closet-card__category">
          {categoryLabel?.emoji} {categoryLabel?.label}
        </span>
        <span className="closet-card__tags">
          {THICKNESS_LABEL[item.thickness]} · {item.seasons.map((season) => SEASON_LABEL[season]).join('/')}
          {item.waterproof && ' · 방수'}
        </span>
      </div>

      <div className="closet-card__status" role="group" aria-label="옷 상태">
        {STATUS_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`chip ${item.status === option.value ? 'chip--on' : ''}`}
            aria-pressed={item.status === option.value}
            onClick={() => onStatusChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <Button variant="danger" className="closet-card__delete" onClick={onDelete} aria-label={`${altText} 삭제`}>
        삭제
      </Button>
    </li>
  )
}

function SelectableClothingCard({
  item,
  selected,
  onToggle,
}: {
  item: ClothingWithUrl
  selected: boolean
  onToggle: () => void
}) {
  const categoryLabel = CATEGORY_OPTIONS.find((option) => option.value === item.category)
  const altText = `${categoryLabel?.label ?? '옷'} · ${THICKNESS_LABEL[item.thickness]}`

  return (
    <li className={`closet-card closet-card--selectable ${selected ? 'closet-card--selected' : ''}`}>
      <button type="button" className="closet-card__select" onClick={onToggle} aria-pressed={selected}>
        {item.imageUrl ? (
          <img className="closet-card__photo" src={item.imageUrl} alt={altText} loading="lazy" />
        ) : (
          <div className="closet-card__photo closet-card__photo--missing" aria-label="사진을 불러올 수 없음">
            {categoryLabel?.emoji ?? '👕'}
          </div>
        )}
        <span className="closet-card__select-mark" aria-hidden="true">
          {selected ? '✓' : ''}
        </span>
      </button>
      <div className="closet-card__meta">
        <span className="closet-card__category">
          {categoryLabel?.emoji} {categoryLabel?.label}
        </span>
      </div>
    </li>
  )
}
