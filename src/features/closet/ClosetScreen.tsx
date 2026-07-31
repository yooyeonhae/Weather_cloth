import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import type { ClothingCategory } from '@/types/clothing'
import { SEASON_LABEL, THICKNESS_LABEL } from '@/types/clothing'
import { CATEGORY_OPTIONS, FILTER_OPTIONS } from './options'
import { useClothes, useDeleteClothing } from './queries'
import type { ClothingWithUrl } from './queries'

type Filter = ClothingCategory | 'all'

/** 옷장 목록 (부모가 주로 보지만 아이도 볼 수 있어 사진 중심으로 구성). */
export function ClosetScreen({ childNickname }: { childNickname: string }) {
  const [filter, setFilter] = useState<Filter>('all')
  const { data, isPending, isError } = useClothes()
  const deleteClothing = useDeleteClothing()

  const items = data ?? []
  const visible = filter === 'all' ? items : items.filter((item) => item.category === filter)

  return (
    <main className="screen">
      <header className="screen__header">
        <h1 className="screen__title">{childNickname}의 옷장</h1>
        <Link className="btn btn--primary btn--parent btn--link" to="/closet/new">
          + 옷 추가
        </Link>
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
          <Link className="btn btn--primary btn--parent btn--link" to="/closet/new">
            옷 등록하기
          </Link>
        </div>
      )}

      {visible.length > 0 && (
        <ul className="closet-grid">
          {visible.map((item) => (
            <ClothingCard
              key={item.id}
              item={item}
              onDelete={() => {
                if (window.confirm('이 옷을 옷장에서 지울까요? 사진도 함께 삭제됩니다.')) {
                  deleteClothing.mutate(item)
                }
              }}
            />
          ))}
        </ul>
      )}

      {deleteClothing.isError && <p className="alert alert--error">삭제하지 못했습니다. 다시 시도해주세요.</p>}
    </main>
  )
}

function ClothingCard({ item, onDelete }: { item: ClothingWithUrl; onDelete: () => void }) {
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

      <Button variant="danger" className="closet-card__delete" onClick={onDelete} aria-label={`${altText} 삭제`}>
        삭제
      </Button>
    </li>
  )
}
