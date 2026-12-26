import { serverUrl } from '../api/server'
import { notify } from '../data/feedback'
import { useState, useEffect } from 'react'
import '../styles/Auth.css'
import '../styles/Signup.css'

const Signup = ({ organizationCode, onGoLogin }) => {
  const [inviteCode, setInviteCode] = useState(
    typeof organizationCode === 'string' ? organizationCode : ''
  )
  const [userName, setUserName] = useState('')
  const [email, setEmail] = useState('')
  const [loginid, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [positionId, setPositionId] = useState('')
  const [agreedToTerms, setAgreedTerms] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [signupError, setSignupError] = useState('')
  const [departments, setDepartments] = useState([])
  const [positions, setPositions] = useState([])

  const handleInviteCodeChange = (event) => {
    setInviteCode(event.target.value)
    setDepartmentId('')
    setPositionId('')
    setDepartments([])
    setPositions([])
    setSignupError('')
  }

  // 회사 코드로 DB에서 부서·직급 불러오기
  useEffect(() => {
    if (!inviteCode.trim()) return
    const controller = new AbortController()

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `${serverUrl}/auth/organization?code=${encodeURIComponent(inviteCode.trim())}`,
          { signal: controller.signal }
        )
        const data = await res.json()

        if (controller.signal.aborted) return
        if (!res.ok) throw new Error(data.message)

        setDepartments(data.departments)
        setPositions(data.positions)
        setSignupError('')
      } catch (err) {
        if (controller.signal.aborted) return
        setDepartments([])
        setPositions([])
        setSignupError(err.message || '회사 코드를 확인해 주세요.')
      }
    }, 500)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [inviteCode])

  const filteredPositions = positions.filter(
    (position) => String(position.DEPARTMENT_ID) === String(departmentId)
  )

  const handleSignup = async () => {
    if (inviteCode.trim() === '') {
      setSignupError('회사 초대코드를 입력해 주세요.')
      return
    }
    if (loginid.trim() === '') {
      setSignupError('아이디를 입력해 주세요.')
      return
    }
    if (password === '') {
      setSignupError('비밀번호를 입력해 주세요.')
      return
    }
    if (userName.trim() === '') {
      setSignupError('이름을 입력해 주세요.')
      return
    }
    if (email.trim() === '') {
      setSignupError('이메일을 입력해 주세요.')
      return
    }
    if (!email.includes('@')) {
      setSignupError('이메일 주소에 @를 포함해 주세요.')
      return
    }
    if (departmentId === '') {
      setSignupError('부서를 선택해 주세요.')
      return
    }
    if (positionId === '') {
      setSignupError('직급을 선택해 주세요.')
      return
    }
    if (!agreedToTerms) {
      setSignupError('이용약관에 동의하세요')
      return
    }

    try {
      const response = await fetch(serverUrl + '/auth/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          inviteCode,
          loginId: loginid,
          password,
          userName,
          email,
          departmentId,
          positionId,
        }),
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.message)

      setSignupError('')
      notify(data.message || '가입 요청을 보냈어요.')
      onGoLogin()
    } catch (err) {
      setSignupError(err.message || '회원가입에 실패했습니다.')
    }
  }

  return (
    <main className="signup-page">
      <div className="signup-brand">
        <span aria-hidden="true">W</span>
        WORKFIT
      </div>

      <section className="auth-card signup-card" aria-labelledby="signupTitle">
        <header className="signup-heading">
          <h1 id="signupTitle">회원가입</h1>
          <p>회사 초대코드를 입력하고 직원 정보를 등록해 주세요.</p>
        </header>

        <div className="signup-wide">
          <label htmlFor="inviteCode">회사초대코드</label>
          <input
            type="text"
            id="inviteCode"
            placeholder="코드를 입력해주세요"
            value={inviteCode}
            onChange={handleInviteCodeChange}
          />
        </div>

        <div>
          <label htmlFor="loginid">아이디</label>
          <input
            id="loginid"
            type="text"
            maxLength={50}
            value={loginid}
            onChange={(e) => setLoginId(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="password">패스워드</label>
          <input
            id="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <label>
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(e) => setShowPassword(e.target.checked)}
            />
            비밀번호 표시
          </label>
        </div>

        <div>
          <label htmlFor="userName">이름</label>
          <input
            id="userName"
            type="text"
            maxLength={20}
            placeholder="이름을 입력하세요"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="departmentId">부서</label>
          <select
            id="departmentId"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value)
              setPositionId('')
            }}
          >
            <option value="">부서를 선택하세요</option>
            {departments.map((department) => (
              <option
                key={department.DEPARTMENT_ID}
                value={department.DEPARTMENT_ID}
              >
                {department.DEPARTMENT_NAME}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="signupEmail">이메일</label>
          <input
            id="signupEmail"
            maxLength={200}
            type="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="positionId">직급</label>
          <select
            id="positionId"
            value={positionId}
            onChange={(e) => setPositionId(e.target.value)}
          >
            <option value="">직급을 선택하세요</option>
            {filteredPositions.map((position) => (
              <option
                key={position.POSITION_ID}
                value={position.POSITION_ID}
              >
                {position.POSITION_NAME}
              </option>
            ))}
          </select>
        </div>

        <label className="terms-row">
          <input
            type="checkbox"
            checked={agreedToTerms}
            onChange={(e) => setAgreedTerms(e.target.checked)}
          />
          <span>이용약관에 동의 합니다</span>
        </label>

        {signupError && (
          <p className="signup-error" role="alert">{signupError}</p>
        )}

        <button
          type="button"
          className="primary-button"
          onClick={handleSignup}
        >
          가입 신청
        </button>

        <div className="signup-footer">
          <span>이미 계정이 있으신가요?</span>
          <button type="button" onClick={onGoLogin}>로그인</button>
        </div>
      </section>
    </main>
  )
}

export default Signup