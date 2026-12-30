import { serverUrl } from '../api/server'
import { useState } from 'react'
import CompanyLogo from './CompanyLogo'
import { companyLogo } from '../data/companyLogos'
import '../styles/Auth.css'

const Login = ({ organizationCode, onGoHome, onGoSignup, onLogin }) => {
    const logo = companyLogo(organizationCode)
    const [loginId, setLoginId] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [loginError, setLoginError] = useState('')

    const handleLogin = async (e) => {
        e.preventDefault()
        if (loginId.trim() === '') {
            setLoginError('아이디를 입력해 주세요.')
            return
        }
        if (password === '') {
            setLoginError('비밀번호를 입력해 주세요.')
            return
        }

        try {
            // Node 서버로 로그인 정보 전송
            const response = await fetch(serverUrl + '/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ organizationCode, loginId, password }),
            })
            const data = await response.json()
            if (!response.ok) throw new Error(data.message)

            setLoginError('')
            onLogin(data.user)
        } catch (err) {
            setLoginError(err.message || '아이디 또는 비밀번호가 올바르지 않습니다.')
        }
    }

    return (
        <main className='auth-card'>
            {logo && <div className="auth-company-logo"><CompanyLogo logo={logo} /></div>}
            <h1>로그인</h1>
            {organizationCode && !logo && <p>{organizationCode} 워크스페이스</p>}
            <form onSubmit={handleLogin}>
                <label htmlFor="loginId">아이디</label>
                <input id="loginId"
                    type="text"
                    autoComplete="username"
                    maxLength={50}
                    value={loginId}
                    onChange={(e) => {
                        setLoginId(e.target.value)
                        if (loginError === '아이디를 입력해 주세요.' && e.target.value.trim() !== '') {
                            setLoginError('')
                        }
                    }} />
                <div>
                    <label htmlFor="password">비밀번호</label>
                    <input id="password" type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                            setPassword(e.target.value)
                            if (loginError === '비밀번호를 입력해 주세요.' && e.target.value !== '') {
                                setLoginError('')
                            }
                        }}
                    />
                </div>
                <label>
                    <input
                        type="checkbox"
                        checked={showPassword}
                        onChange={(e) => setShowPassword(e.target.checked)}
                    />
                    비밀번호 표시
                </label>
                {loginError && <p role="alert">{loginError}</p>}
                <button type="submit" className="lux-btn lux-btn-obsidian">로그인</button>
            </form>
            <div className='auth-links'>
                <button type="button" className="lux-btn lux-btn-alabaster" onClick={onGoSignup}>회원가입</button>
                <button type="button" className="lux-btn lux-btn-soft" onClick={onGoHome}>홈으로</button>
            </div>
        </main>
    )
}

export default Login
