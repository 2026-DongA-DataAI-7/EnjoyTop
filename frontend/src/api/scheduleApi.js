import { useEffect, useState } from 'react'
import { request, problemText } from './request'

export function useSchedules() {
  const [items, setItems] = useState([])
  const [error, setError] = useState('')
  useEffect(() => {
    let seq = 0
    async function refresh() {
      const current = ++seq
      try {
        const result = await request('schedules')
        if (current !== seq) return
        setItems(result)
        setError('')
      } catch (err) {
        if (current === seq) setError(problemText(err))
      }
    }
    refresh()
    window.addEventListener('schedule:changed', refresh)
    return () => {
      seq++
      window.removeEventListener('schedule:changed', refresh)
    }
  }, [])
  return { items, error, setItems }
}

export const saveSchedule = (item, remove = false) =>
  request('schedules', remove ? 'DELETE' : 'POST', item)

export const respondToInvite = (messageId, version, response) =>
  request('schedules/respond', 'POST', { messageId, version, response })
