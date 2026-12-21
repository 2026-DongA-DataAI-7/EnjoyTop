import { useState } from 'react'
import '../styles/Account.css'

const AccountPanel = ({
  page, setPage, user, policy, onSavePolicy, requests, onReview, onLogout,
}) => {
  const [draft, setDraft] = useState(policy)
  const [notice, setNotice] = useState('')
  const pending = requests.filter((item) => item.status === '대기')

  const update = (key, value) => {
    setNotice('')
    setDraft((prev) => ({ ...prev, [key]: value }))
  }

  if (page === 'more') {
    return (
      <section className="account-area">
        <div className="account-content">
          <h1>더보기</h1>

          <article className="account-card account-identity">
            <span className="account-avatar">{user.name.slice(0, 1)}</span>
            <div>
              <small>내 프로필</small>
              <h2>{user.name}</h2>
              <p>{policy.company} · {user.department} · {user.position}</p>
              <p>{user.email}</p>
            </div>
          </article>

          <div className="account-card account-links">
            <button type="button" onClick={() => setPage('settings')}>
              <strong>관계 설정</strong>
              <small>직원별 관계와 말투 강도</small>
            </button>

            {user.isAdmin && (
              <button type="button" onClick={() => setPage('admin')}>
                <strong>관리자 설정</strong>
                <small>기업 정보 · 기본 문체 · 가입 승인</small>
              </button>
            )}
          </div>

          <button className="account-back" type="button" onClick={onLogout}>
            로그아웃
          </button>
        </div>
      </section>
    )
  }

  if (!user.isAdmin) return <p>관리자 권한이 필요해요.</p>

  return (
    <section className="account-area">
      <div className="account-content">
        <button className="account-back" type="button" onClick={() => setPage('more')}>
          ← 내 프로필
        </button>
        <h1>관리자 설정</h1>

        <form
          className="account-card"
          onSubmit={(e) => {
            e.preventDefault()
            if (!draft.company.trim()) {
              setNotice('기업명을 입력해 주세요.')
              return
            }
            onSavePolicy({ ...draft, company: draft.company.trim() })
            setNotice('설정을 저장했어요.')
          }}
        >
          <h2>기업 정보 · 정책</h2>
          <div className="policy-fields">
            <label>
              기업명
              <input required value={draft.company}
                onChange={(e) => update('company', e.target.value)} />
            </label>

            <label>
              기업 유형
              <select value={draft.companyType}
                onChange={(e) => update('companyType', e.target.value)}>
                <option>일반기업</option>
                <option>공공기관</option>
                <option>교육기관</option>
              </select>
            </label>

            <label>
              기본 문체
              <select value={draft.defaultTone}
                onChange={(e) => update('defaultTone', e.target.value)}>
                <option>해요체</option>
                <option>합쇼체</option>
              </select>
            </label>

            <label>
              가입 승인
              <select value={draft.approval}
                onChange={(e) => update('approval', e.target.value)}>
                <option>관리자 승인</option>
                <option>자동 승인</option>
              </select>
            </label>
          </div>

          
          <button className="account-primary" type="submit">설정 저장</button>
          <p role="status">{notice}</p>
        </form>

        <article className="account-card">
          <h2>가입 승인 <small>대기 {pending.length}명</small></h2>
          {requests.length === 0 ? (
            <p>아직 접수된 가입 신청이 없어요.</p>
          ) : (
            <div className="approval-scroll">
              <table>
                <thead>
                  <tr>
                    {['이름', '이메일', '부서 · 직급', '요청 시각', '처리'].map((title) => (
                      <th key={title} scope="col">{title}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {requests.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td>{item.email}</td>
                      <td>{item.department} · {item.position}</td>
                      <td>{new Date(item.createdAt).toLocaleString('ko-KR')}</td>
                      <td>
                        {item.status === '대기' ? (
                          <div className="approval-actions">
                            <button type="button" onClick={() => onReview(item.id, '승인')}>
                              승인
                            </button>
                            <button type="button" onClick={() => onReview(item.id, '거절')}>
                              거절
                            </button>
                          </div>
                        ) : item.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </div>
    </section>
  )
}

export default AccountPanel