import { useRef, useState } from 'react'
import { request, problemText } from '../api/request'
import { resizeLogo } from '../data/companyLogos'
import { confirmAction, notify } from '../data/feedback'
import CompanyLogo from './CompanyLogo'

// 관리자가 회사 로고를 올리거나 지워요. 고르면 바로 저장돼요.
const LogoEditor = ({ logo, onChange }) => {
  const picker = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async (read, message) => {
    setBusy(true)
    setError('')
    try {
      const saved = await request('admin/logo', 'PUT', { logo: await read() })
      onChange(saved.logo)
      notify(message)
    } catch (err) {
      setError(problemText(err))
    } finally {
      setBusy(false)
    }
  }
  const pick = event => {
    const file = event.target.files[0]
    event.target.value = ''
    if (file) save(() => resizeLogo(file), '회사 로고를 저장했어요.')
  }
  const remove = async () => {
    if (await confirmAction('올린 로고를 지우고 기본 로고를 사용할까요?', '로고 삭제', 'danger')) {
      save(() => null, '회사 로고를 삭제했어요.')
    }
  }

  return (
    <div className="logo-editor" role="group" aria-label="회사 로고">
      <span className="logo-preview">{logo ? <CompanyLogo logo={logo} /> : 'work-fit'}</span>
      <input hidden ref={picker} type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} />
      <button type="button" className="account-back" disabled={busy} onClick={() => picker.current.click()}>
        {busy ? '처리 중…' : logo?.image ? '로고 변경' : '로고 등록'}
      </button>
      {logo?.image && <button type="button" className="account-back" disabled={busy} onClick={remove}>로고 삭제</button>}
      <small>JPG · PNG · WebP / 최대 5MB / 배경이 투명한 가로형 PNG를 권장해요.</small>
      {error && <small role="alert">{error}</small>}
    </div>
  )
}

export default LogoEditor
