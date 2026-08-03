import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useAddShoppingLink, useDeleteShoppingLink, useShoppingLinks } from './queries'

/** 보호자가 등록한 쇼핑몰 링크 관리(PRD 6.1 5·6번). 옷이 부족한 날 홈 화면에서 노출된다. */
export function ShoppingLinksSection() {
  const { data: links, isPending } = useShoppingLinks()
  const addLink = useAddShoppingLink()
  const deleteLink = useDeleteShoppingLink()

  const [label, setLabel] = useState('')
  const [url, setUrl] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  function handleAdd(event: React.FormEvent) {
    event.preventDefault()
    const trimmedLabel = label.trim()
    const trimmedUrl = url.trim()
    if (!trimmedLabel || !trimmedUrl) return setFormError('이름과 주소를 모두 입력해주세요.')
    if (!/^https?:\/\//i.test(trimmedUrl)) return setFormError('주소는 http:// 또는 https://로 시작해야 해요.')

    setFormError(null)
    addLink.mutate(
      { label: trimmedLabel, url: trimmedUrl },
      {
        onSuccess: () => {
          setLabel('')
          setUrl('')
        },
        onError: () => setFormError('추가하지 못했습니다. 다시 시도해주세요.'),
      },
    )
  }

  return (
    <section className="settings-section">
      <h2 className="settings-section__title">즐겨찾는 옷 쇼핑몰</h2>
      <p className="field__hint">계절에 맞는 옷이 부족할 때 홈 화면에서 바로 이동할 수 있는 링크예요.</p>

      {!isPending && links && links.length > 0 && (
        <ul className="link-list">
          {links.map((link) => (
            <li key={link.id} className="link-list__item">
              <span className="link-list__label">{link.label}</span>
              <a className="link-list__visit" href={link.url} target="_blank" rel="noopener noreferrer">
                바로가기
              </a>
              <Button type="button" variant="danger" onClick={() => deleteLink.mutate(link.id)}>
                삭제
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form className="form" onSubmit={handleAdd}>
        <label className="field">
          <span className="field__label">쇼핑몰 이름</span>
          <input
            className="field__input"
            maxLength={40}
            placeholder="예: 무신사 키즈"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
          />
        </label>
        <label className="field">
          <span className="field__label">주소(URL)</span>
          <input
            className="field__input"
            type="url"
            maxLength={500}
            placeholder="https://..."
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        </label>
        {formError && <p className="alert alert--error">{formError}</p>}
        <Button type="submit" variant="secondary" disabled={addLink.isPending}>
          {addLink.isPending ? '추가하는 중…' : '추가'}
        </Button>
      </form>
    </section>
  )
}
