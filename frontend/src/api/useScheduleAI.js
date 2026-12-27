import { useEffect, useState } from 'react'
import { serverUrl } from './server'
import { answerKey, findUnclear } from '../data/chatSchedule'

// 규칙으로 판단하지 못한 메시지를 최근 것부터 하나씩 AI에 물어봐요.
// AI 서버가 꺼져 있으면 답이 없을 뿐이고, 단어 규칙은 그대로 동작해요.
export function useScheduleAI(room, messages) {
  const [answers, setAnswers] = useState({})
  const target = findUnclear(room, messages, answers)
  const key = target ? answerKey(target) : ''
  const messageId = target?.id
  const { id: roomId, membershipId } = room

  useEffect(() => {
    if (!key) return
    const abort = new AbortController()
    const ask = async () => {
      try {
        const response = await fetch(serverUrl + '/api/ai/schedule', {
          method: 'POST', credentials: 'include', signal: abort.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId, membershipId, messageId }),
        })
        if (!response.ok) return
        const { schedule } = await response.json()
        setAnswers(prev => ({ ...prev, [key]: schedule === true }))
      } catch { /* 다음 메시지가 오거나 방을 다시 열면 다시 물어봐요. */ }
    }
    ask()
    return () => abort.abort()
  }, [key, roomId, membershipId, messageId])

  return answers
}
