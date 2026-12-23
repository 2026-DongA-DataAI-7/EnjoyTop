import { serverUrl } from '../api/server'
import { useState } from 'react'
import '../styles/Home.css'

const Home = ({ onEnterOrganization, onGoSignup }) => {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleEnter = async (e) => {
    e.preventDefault()

    const organizationCode = code.trim().toUpperCase()

    if (organizationCode === '') {
      setError('회사 코드를 입력해 주세요.')
      return
    }

    try {
      setLoading(true)
      setError('')

      const response = await fetch(
        `${serverUrl}/auth/organization?code=${encodeURIComponent(organizationCode)}`
      )
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || '회사 코드를 확인해 주세요.')
      }

      onEnterOrganization(organizationCode)
    } catch (err) {
      setError(err.message || '회사 코드를 확인해 주세요.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="home-page">
      <div className="home-brand">WORKFIT</div>

      <section className="home-entry">
        <h1>회사 코드를 입력해 주세요.</h1>

        <form onSubmit={handleEnter}>
          <label htmlFor="organizationCode">회사 코드</label>
          <input
            id="organizationCode"
            type="text"
            placeholder="회사 코드를 입력하세요"
            value={code}
            onChange={(e) => {
              setCode(e.target.value)
              setError('')
            }}
            enterKeyHint="go"
            aria-describedby="codeHint"
            aria-invalid={Boolean(error)}
          />
          <p id="codeHint">
            코드를 입력한 뒤 Enter를 누르면 로그인 화면으로 이동해요.
          </p>
          {loading && <p>회사 코드를 확인하고 있습니다.</p>}
          {error && <p className="home-error" role="alert">{error}</p>}
        </form>

        <button
          type="button"
          onClick={() => onGoSignup(code.trim().toUpperCase())}
        >
          회원가입
        </button>
      </section>
    </main>
  )
}

export default Home