import ProfilePhoto from './ProfilePhoto'
import { useRef, useState } from 'react'
import { resizePhoto, saveProfile } from '../data/profile'
import { problemText } from '../api/request'

const ProfileEditor = ({ user, onSave }) => {
  const dialog = useRef(null)
  const picker = useRef(null)
  const revision = useRef(0)
  const [draft, setDraft] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const change = (field, value) => {
    setDraft(prev => ({ ...prev, [field]: value }))
    setError('')
  }
  const open = () => {
    revision.current++
    setBusy(false)
    setError('')
    setDraft({
      displayName: user.displayName || user.name,
      contactEmail: user.contactEmail || '',
      statusText: user.statusText || '',
      photo: user.photo || '',
    })
    dialog.current.showModal()
  }
  const pick = async event => {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    const id = ++revision.current
    setBusy(true)
    try {
      const photo = await resizePhoto(file)
      if (id === revision.current) change('photo', photo)
    } catch (err) {
      if (id === revision.current) setError(err.message)
    } finally {
      if (id === revision.current) setBusy(false)
    }
  }
  const submit = async event => {
    event.preventDefault()
    if (busy) return
    try {
      setBusy(true)
      onSave(await saveProfile(user, draft))
      dialog.current?.close()
    } catch (err) { setError(problemText(err)) }
    finally { setBusy(false) }
  }
  return <>
    <button type="button" className="profile-edit" disabled={!user.profileReady || busy} aria-haspopup="dialog" onClick={open}>프로필 수정</button>
    <dialog className="profile-dialog" aria-labelledby="profile-title" ref={dialog}>
      <form onSubmit={submit}>
        <h2 id="profile-title">프로필 수정</h2>
        <small>저장하면 같은 회사 직원에게 프로필이 표시돼요. 로그인 정보는 그대로 유지돼요.</small>
        <div className="profile-photo">
          <span className="account-avatar">
            <ProfilePhoto src={draft.photo} fallback={draft.displayName?.trim()[0] || '나'} alt="사진 미리보기" />
          </span>
          <input hidden ref={picker} type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} />
          <button type="button" disabled={busy} onClick={() => picker.current.click()}>
            {busy ? '처리 중' : draft.photo ? '사진 변경' : '사진 등록'}
          </button>
          {draft.photo && <button type="button" disabled={busy} onClick={() => change('photo','')}>사진 삭제</button>}
        </div>
        <small>JPG · PNG · WebP / 최대 5MB / 가운데를 정사각형으로 잘라요.</small>
        <label>표시 이름
          <input required maxLength={20} value={draft.displayName ?? ''} onChange={e => change('displayName',e.target.value)} />
        </label>
        <label>연락용 이메일
          <input type="email" maxLength={200} placeholder={user.email} value={draft.contactEmail ?? ''}
            onChange={e => change('contactEmail',e.target.value)} />
        </label>
        <label>상태 메시지
          <input maxLength={60} placeholder="예) 오후 3시까지 회의 중" value={draft.statusText ?? ''}
            onChange={e => change('statusText',e.target.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={() => dialog.current.close()}>취소</button>
          <button type="submit" disabled={busy}>저장</button>
        </footer>
      </form>
    </dialog>
  </>
}

export default ProfileEditor
