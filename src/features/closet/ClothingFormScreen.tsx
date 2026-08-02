import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { ChipGroup, MultiChipGroup } from '@/components/ui/ChipGroup'
import type { ClothingCategory, ClothingThickness, Season } from '@/types/clothing'
import { CATEGORY_OPTIONS, SEASON_OPTIONS, THICKNESS_OPTIONS } from './options'
import { useAddClothing } from './queries'

const MAX_FILE_BYTES = 15 * 1024 * 1024 // 리사이즈 전 원본 상한

/**
 * 옷 사진 등록 + 속성 태깅 (부모용 화면).
 *
 * 자동 이미지 인식은 PRD 9장 제외 범위이므로 전부 수동 태깅이다.
 * 색상 필드도 두지 않는다(최소 속성: 카테고리/두께감/계절/방수).
 */
export function ClothingFormScreen({ childId }: { childId: string }) {
  const navigate = useNavigate()
  const addClothing = useAddClothing(childId)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [category, setCategory] = useState<ClothingCategory | null>(null)
  const [thickness, setThickness] = useState<ClothingThickness | null>(null)
  const [seasons, setSeasons] = useState<Season[]>([])
  const [waterproof, setWaterproof] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null
    setFormError(null)
    if (selected && selected.size > MAX_FILE_BYTES) {
      setFormError('사진이 너무 큽니다. 다른 사진을 골라주세요.')
      setFile(null)
      return
    }
    setFile(selected)
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!file) return setFormError('옷 사진을 골라주세요.')
    if (!category) return setFormError('어떤 옷인지 골라주세요.')
    if (!thickness) return setFormError('두께감을 골라주세요.')
    if (seasons.length === 0) return setFormError('입는 계절을 하나 이상 골라주세요.')

    setFormError(null)
    addClothing.mutate(
      { file, category, thickness, seasons, waterproof },
      {
        onSuccess: () => navigate('/closet'),
        onError: () => setFormError('등록에 실패했습니다. 네트워크 연결을 확인하고 다시 시도해주세요.'),
      },
    )
  }

  return (
    <main className="screen screen--parent">
      <h1 className="screen__title">옷 등록</h1>
      <p className="screen__lead">사진 한 장과 네 가지만 골라주세요.</p>

      <form className="form" onSubmit={handleSubmit}>
        <div className="field">
          <span className="field__label">옷 사진 *</span>
          <input
            ref={fileInputRef}
            className="visually-hidden"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
          />
          <button type="button" className="photo-picker" onClick={() => fileInputRef.current?.click()}>
            {previewUrl ? (
              <img className="photo-picker__preview" src={previewUrl} alt="고른 옷 사진" />
            ) : (
              <span className="photo-picker__placeholder">
                <span className="photo-picker__icon" aria-hidden="true">
                  📷
                </span>
                사진 고르기
              </span>
            )}
          </button>
          <span className="field__hint">
            옷만 보이게 찍으면 아이가 알아보기 쉽습니다. 저장 전에 자동으로 크기를 줄입니다.
          </span>
        </div>

        <ChipGroup legend="어떤 옷인가요?" options={CATEGORY_OPTIONS} value={category} onChange={setCategory} required />

        <ChipGroup legend="두께감" options={THICKNESS_OPTIONS} value={thickness} onChange={setThickness} required />

        <MultiChipGroup legend="입는 계절" options={SEASON_OPTIONS} values={seasons} onChange={setSeasons} required />

        <label className="toggle">
          <input type="checkbox" checked={waterproof} onChange={(e) => setWaterproof(e.target.checked)} />
          <span>비 와도 괜찮아요 (방수)</span>
        </label>

        {formError && <p className="alert alert--error">{formError}</p>}

        <Button type="submit" disabled={addClothing.isPending}>
          {addClothing.isPending ? '등록 중…' : '등록하기'}
        </Button>
        <Button type="button" variant="secondary" onClick={() => navigate('/closet')}>
          취소
        </Button>
      </form>
    </main>
  )
}
