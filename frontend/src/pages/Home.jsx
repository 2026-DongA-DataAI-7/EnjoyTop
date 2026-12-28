import { serverUrl } from '../api/server'
import { useState } from 'react'
import '../styles/Home.css'

const Home = ({ onEnterOrganization }) => {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleEnter = async (e) => {
    e.preventDefault()
    if (loading) return

    const organizationCode = code.trim().toUpperCase()

    if (organizationCode === '') {
      setError('회사코드를 입력해주세요.')
      return
    }

    try {
      setLoading(true)
      setError('')

      const response = await fetch(
        `${serverUrl}/auth/organization?code=${encodeURIComponent(organizationCode)}`
      )
      const data = await response.json()

      if (response.status === 404) {
        setError('잘못된 회사코드입니다.')
        return
      }
      if (!response.ok || !data.ok) {
        setError(data.message || '회사 코드를 확인할 수 없습니다. 다시 시도해 주세요.')
        return
      }

      onEnterOrganization(organizationCode)
    } catch {
      setError('서버 연결을 확인한 후 다시 시도해 주세요.')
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
            readOnly={loading}
            aria-describedby={error ? 'codeError' : undefined}
            aria-invalid={Boolean(error)}
          />
          <div id="codeError" className="home-error" role="alert">{error}</div>
          <button type="submit" disabled={loading}>
            {loading ? '회사 코드 확인 중…' : '로그인 화면으로 이동'}
          </button>
        </form>
      </section>
    </main>
  )
}

export default Home
