import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import type { ChildProfile } from '@/types/clothing'
import { useAddChild, useDeleteChild, useRenameChild, useSetActiveChild } from './queries'

/** 다자녀 프로필 관리(PRD 6.1 2번): 추가/전환/이름변경/삭제. */
export function ChildrenSection({ children, activeChildId }: { children: ChildProfile[]; activeChildId: string | null }) {
  const addChild = useAddChild()
  const renameChild = useRenameChild()
  const deleteChild = useDeleteChild()
  const setActiveChild = useSetActiveChild()

  const [nickname, setNickname] = useState('')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')

  function handleAdd(event: React.FormEvent) {
    event.preventDefault()
    const trimmed = nickname.trim()
    if (!trimmed) return
    addChild.mutate(trimmed, { onSuccess: () => setNickname('') })
  }

  function handleRenameSubmit(event: React.FormEvent, childId: string) {
    event.preventDefault()
    const trimmed = renameValue.trim()
    if (!trimmed) return
    renameChild.mutate({ childId, nickname: trimmed }, { onSuccess: () => setRenamingId(null) })
  }

  function handleDelete(child: ChildProfile) {
    if (window.confirm(`${child.nickname}의 옷장과 기록을 모두 지울까요? 되돌릴 수 없어요.`)) {
      deleteChild.mutate(child.id)
    }
  }

  return (
    <section className="settings-section">
      <h2 className="settings-section__title">아이 관리</h2>

      {children.length > 0 && (
        <ul className="children-list">
          {children.map((child) => (
            <li key={child.id} className="children-list__item">
              {renamingId === child.id ? (
                <form className="children-list__rename" onSubmit={(event) => handleRenameSubmit(event, child.id)}>
                  <input
                    className="field__input"
                    autoFocus
                    maxLength={20}
                    value={renameValue}
                    onChange={(event) => setRenameValue(event.target.value)}
                  />
                  <Button type="submit" disabled={renameChild.isPending}>
                    저장
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setRenamingId(null)}>
                    취소
                  </Button>
                </form>
              ) : (
                <>
                  <span className="children-list__name">{child.nickname}</span>
                  {child.id === activeChildId ? (
                    <span className="badge">보는 중</span>
                  ) : (
                    <Button type="button" variant="secondary" onClick={() => setActiveChild.mutate(child.id)}>
                      전환
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setRenamingId(child.id)
                      setRenameValue(child.nickname)
                    }}
                  >
                    이름 변경
                  </Button>
                  <Button type="button" variant="danger" onClick={() => handleDelete(child)}>
                    삭제
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <form className="form" onSubmit={handleAdd}>
        <label className="field">
          <span className="field__label">아이 추가</span>
          <input
            className="field__input"
            maxLength={20}
            placeholder="예: 지우"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
          />
        </label>
        <Button type="submit" variant="secondary" disabled={addChild.isPending || nickname.trim().length === 0}>
          {addChild.isPending ? '추가하는 중…' : '아이 추가'}
        </Button>
        {addChild.isError && <p className="alert alert--error">추가하지 못했습니다. 다시 시도해주세요.</p>}
      </form>
    </section>
  )
}
