import { useState } from 'react'
import '../styles/Home.css'

const Home = ({ onEnterOrganization, onGoSignup }) => {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  const handleEnter = (e) => {
    e.preventDefault()

    const organizationCode = code.trim().toUpperCase()

    if (organizationCode === '') {
      setError('조직 코드를 입력해 주세요.')
      return
    }

    if (organizationCode !== '엔조이팀') {
      setError('조직 코드를 확인해 주세요.')
      return
    }

    onEnterOrganization(organizationCode)
  }

  return (
    <main className="home-page">
      <div className="home-brand">WORKFIT</div>

      <section className="home-entry">
        <h1>조직 코드를 입력해 주세요.</h1>

        <form onSubmit={handleEnter}>
          <label htmlFor="organizationCode">조직 코드</label>
          <input
            id="organizationCode"
            type="text"
            placeholder="예: 엔조이팀"
            value={code}
            onChange={(e) => {
              setCode(e.target.value)
              setError('')
            }}
            enterKeyHint="go"
            aria-describedby="codeHint"
            aria-invalid={Boolean(error)}
          />
          <p id="codeHint">코드를 입력한 뒤 Enter를 누르면 로그인 화면으로 이동해요.</p>
          {error && <p className="home-error" role="alert">{error}</p>}
        </form>

        <button type="button" onClick={onGoSignup}>회원가입</button>
      </section>
    </main>
  )
}

export default Home