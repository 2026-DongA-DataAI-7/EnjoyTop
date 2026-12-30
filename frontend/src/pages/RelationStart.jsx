import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { problemText } from '../api/request'
import { relationOptions } from '../data/relations'
import '../styles/RelationStart.css'

// 관계를 정하지 않은 직원과 1:1 대화를 시작할 때 뜨는 팝업이에요.
export default function RelationStart({ name, onStart, onSkip, onClose }) {
  const dialog = useRef(null)
  const [relation, setRelation] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  const submit = async (event) => {
    event.preventDefault()
    if (saving || !relation) return
    setSaving(true)
    setError('')
    try {
      // 저장되면 팝업이 사라지고 채팅방이 열려요.
      await onStart(relation)
    } catch (err) {
      setError(problemText(err))
      setSaving(false)
    }
  }

  return (
    <dialog ref={dialog} className="relation-start" aria-labelledby="relation-start-title"
      onCancel={event => { if (saving) event.preventDefault() }} onClose={onClose}>
      <form onSubmit={submit}>
        <header>
          <h2 id="relation-start-title">{name}님과의 관계를 선택해 주세요</h2>
          <button type="button" className="profile-close" aria-label="닫기" disabled={saving}
            onClick={() => dialog.current.close()}><X size={18} aria-hidden="true" /></button>
        </header>
        <div className="relation-start-options" role="group" aria-label="관계">
          {/* DB에 저장되는 RELATION_TYPE 값(0~7) 순서대로 보여줘요. */}
          {relationOptions.map((item) => (
            <button key={item} type="button" disabled={saving} aria-pressed={relation === item}
              onClick={() => setRelation(item)}>{item}</button>
          ))}
        </div>
        {error
          ? <small role="alert">{error}</small>
          : <small>설정하지 않으면 관계 말투가 꺼진 채로 시작해요. 나중에 내 프로필 › 관계 설정에서 바꿀 수 있어요.</small>}
        <footer>
          <button type="button" disabled={saving} onClick={() => dialog.current.close()}>취소</button>
          <button type="button" disabled={saving} onClick={onSkip}>관계 설정 안 함</button>
          <button type="submit" disabled={saving || !relation}>{saving ? '저장 중…' : '대화 시작'}</button>
        </footer>
      </form>
    </dialog>
  )
}
