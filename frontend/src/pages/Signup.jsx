import React from 'react'
import { useState } from 'react'
import { departments, positions } from '../data/organization'
import '../styles/Auth.css'
import '../styles/Signup.css'

const Signup = ({ onGoLogin, onRequestSignup }) => {
  const [inviteCode, setInvieteCode] = useState('')
  const [userName, setUserName] = useState('')
  const [email, setEmail] = useState('')
  const [loginid, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [positionId, setPositionId] = useState('')
  const [agreedToTerms, setAgreedTerms] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [signupError, setSignupError] = useState('')


  const handleSignup = () => {
    if (inviteCode.trim() === '') {
      setSignupError('회사 초대코드를 입력해 주세요.')
      return
    }

    if (inviteCode.trim().toUpperCase() !== 'ENJOY2026') {
      setSignupError('초대 코드가 맞지 않아요. 회사에서 받은 코드를 확인해 주세요.')
      return
    }

    setSignupError('')
    if (loginid.trim() === '') {
      alert('아이디를 입력해 주세요.')
      return
    }
    if (password === '') {
      alert('비밀번호를 입력해 주세요.')
      return
    }
    if (userName.trim() === '') {
      alert('이름을 입력해 주세요.')
      return
    }
    if (userName.trim() === '') {
      alert('이름을 입력해 주세요.')
      return
    }
    if (email.trim() === '') {
      alert('이메일을 입력해 주세요.')
      return
    }
    if (!email.includes('@')) {
      alert('이메일 주소에 @를 포함해 주세요.')
      return
    }
    if (positionId === '') {
      alert('직급을 선택해 주세요.')
      return
    }
    if (!agreedToTerms) {
      alert("이용약관에 동의하세요")
      return
    }
    const department = departments.find((item) => item.id === Number(departmentId))
    const position = positions.find((item) => item.id === Number(positionId))

    if (!department || !position) {
      setSignupError('부서와 직급을 선택해 주세요.')
      return
    }

    const status = onRequestSignup({
      name: userName.trim(),
      email: email.trim(),
      loginId: loginid.trim(),
      department: department.name,
      position: position.name,
    })

    setSignupError('')
    alert(status === '승인' ? '가입 신청이 자동 승인됐어요.' : '가입 신청을 보냈어요.')
    onGoLogin()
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
        <div className='signup-wide'>
          <label htmlFor="inviteCode">회사초대코드</label>
          <input type="text" id="inviteCode" placeholder='코드를 입력해주세요'
            value={inviteCode} onChange={(e) => setInvieteCode(e.target.value)} />
        </div>
        <div>
          <label htmlFor="loginid">아이디</label>
          <input id="loginid"
            type="text"
            maxLength={50}
            value={loginid}
            onChange={(e) => setLoginId(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="password">패스워드</label>
          <input id="password" type={showPassword ? 'text' : 'password'}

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
            onChange={(e) => setDepartmentId(e.target.value)}
          >
            <option value="">부서를 선택하세요</option>

            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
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

            {positions.map((position) => (
              <option key={position.id} value={position.id}>
                {position.name}
              </option>
            ))}
          </select>
        </div>
        <label className='terms-row'>
          <input type="checkbox"
            checked={agreedToTerms}
            onChange={(e) => setAgreedTerms(e.target.checked)}
          />
          <span>이용약관에 동의 합니다</span>
        </label>
        {signupError && (
          <p className="signup-error" role="alert">{signupError}</p>
        )}
        <button type="button" className="primary-button" onClick={handleSignup}>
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