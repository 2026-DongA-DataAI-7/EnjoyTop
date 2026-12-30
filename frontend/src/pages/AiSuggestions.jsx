import { toneLabel } from '../data/tones'
import { Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { serverUrl } from '../api/server'
import '../styles/AiSuggestions.css'

function makeDraft() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('')
}

export default function AiSuggestions({ room, text, relation, tone, contextKey, onPick }) {
    const [draft] = useState(makeDraft)
    const seq = useRef(0)
    const [answer, setAnswer] = useState(null)
    const [retry, setRetry] = useState(0)
    const { id: roomId, membershipId } = room
    const key = JSON.stringify([roomId, membershipId, text, relation, tone, contextKey, retry])
    const long = [...text].length > 700

    useEffect(() => {
        if (long) return
        const abort = new AbortController()
        const revision = seq.current += 2
        const show = value => {
            if (!abort.signal.aborted && seq.current === revision) setAnswer({ key, ...value })
        }
        const timer = setTimeout(async () => {
            show({ loading: true })
            try {
                const response = await fetch(serverUrl + '/api/ai/recommend', {
                    method: 'POST', credentials: 'include', signal: abort.signal,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ roomId, membershipId, draft, revision, text, relation, tone })
                })
                const data = await response.json()
                if (!response.ok) return show({ message: data.message || '추천을 불러오지 못했어요.', error: true })
                if (data.revision !== revision) return
                show(data.suggestions.length ? { items: data.suggestions } : { message: '조금 더 입력하거나 원문을 그대로 보내세요.' })
            } catch {
                show({ message: '추천 서버에 연결할 수 없어요.', error: true })
            }
        }, 600)
        return () => { clearTimeout(timer); abort.abort() }
    }, [key, draft, long, roomId, membershipId, text, relation, tone])

    const visible = answer?.key === key ? answer : null
    if (!long && !visible) return null
    return (
        <section className="wf-ai" aria-label="AI 문장 추천" aria-live="polite">
            <div className="wf-ai-head">
                <Sparkles size={16} aria-hidden="true" />
                <strong>AI 추천</strong>
                <span>{relation} · {toneLabel(tone)}</span>
                {visible?.error && <button type="button" onClick={() => setRetry(n => n + 1)}>다시 시도</button>}
            </div>
            {long ? <p>700자까지 추천할 수 있어요. 원문은 그대로 전송할 수 있어요.</p>
                : visible.loading ? <p>
                    문장을 다듬고 있어요<span className="wf-ai-dots" aria-hidden="true">.<span>.</span><span>.</span></span>
                    <small className="wf-ai-hint">조금 더 입력하면 추천이 빨라질 수 있어요.</small>
                </p>
                : visible.message ? <p>{visible.message}</p>
                : visible.items.map(item => (
                    <button key={item} className="wf-ai-pick" type="button" onClick={() => onPick(item)}>
                        <span>{item}</span><b>적용</b>
                    </button>
                ))}
        </section>
    )
}
