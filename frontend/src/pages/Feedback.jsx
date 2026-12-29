import { Check, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import '../styles/Feedback.css'

const Feedback = () => {
  const dialog = useRef(null)
  const pending = useRef(null)
  const [prompt, setPrompt] = useState(null)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    const show = event => setNotice({ message: event.detail })
    const ask = event => {
      if (pending.current) return event.detail.resolve(false)
      pending.current = event.detail
      setPrompt(event.detail)
    }
    window.addEventListener('workfit:notice', show)
    window.addEventListener('workfit:confirm', ask)
    return () => {
      window.removeEventListener('workfit:notice', show)
      window.removeEventListener('workfit:confirm', ask)
      pending.current?.resolve(false)
      pending.current = null
    }
  }, [])

  useEffect(() => {
    if (prompt) {
      dialog.current.returnValue = ''
      dialog.current.showModal()
    }
  }, [prompt])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  return <>
    <div className="wf-notices" role="status" aria-live="polite" aria-atomic="true">
      {notice && <div className="wf-toast">
        <span aria-hidden="true"><Check size={18} /></span>
        <div>{notice.message}</div>
        <button type="button" aria-label="알림 닫기" onClick={() => setNotice(null)}><X size={18} aria-hidden="true" /></button>
      </div>}
    </div>
    <dialog className="wf-confirm" ref={dialog} aria-labelledby="wf-confirm-title"
      aria-describedby="wf-confirm-message" onClose={event => {
        const answer = event.currentTarget.returnValue === 'accept'
        const request = pending.current
        pending.current = null
        setPrompt(null)
        request?.resolve(answer)
      }}>
      <h2 id="wf-confirm-title">{prompt?.action}</h2>
      <p id="wf-confirm-message">{prompt?.message}</p>
      <footer>
        <button type="button" onClick={() => dialog.current.close('cancel')}>취소</button>
        <button type="button" data-variant={prompt?.variant} onClick={() => dialog.current.close('accept')}>{prompt?.action}</button>
      </footer>
    </dialog>
  </>
}

export default Feedback
