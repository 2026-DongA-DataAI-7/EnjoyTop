import { useCallback, useEffect, useRef, useState } from 'react'
import { importReadMarkers } from '../data/unread'
import { io } from 'socket.io-client'
import { notify } from '../data/feedback'

import { serverUrl } from './server'
import { photoUrl } from '../data/profile'
const empty = { people: [], rooms: [], messagesByRoom: {}, more: [] }
const clock = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' })

function display(message, userId) {
  return {
    ...message,
    sender: message.userId === userId ? 'me' : 'other',
    time: clock.format(new Date(message.sentAt)),
  }
}

function applyChange(state, { roomId, message, action, receipt }, userId) {
  if (receipt) {
    const rooms = state.rooms.map(room => room.id !== receipt.roomId ? room : {
      ...room, members: room.members.map(m =>
        m.membershipId === receipt.membershipId && m.userId === receipt.userId && receipt.messageId > (m.readId ?? 0)
          ? { ...m, readId: receipt.messageId } : m),
    })
    return { ...state, rooms }
  }
  if (!state.rooms.some(room => room.id === roomId)) return state
  const list = state.messagesByRoom[roomId] ?? []
  const index = list.findIndex(item => item.id === message.id)
  if (index < 0 && action !== 'send') return state
  const next = [...list]
  if (index < 0) {
    next.push(display(message, userId))
    next.sort((a, b) => a.id - b.id)
  } else {
    next[index] = display(message, userId)
  }
  const rooms = action === 'send'
    ? [...state.rooms].sort((a, b) => Number(b.id === roomId) - Number(a.id === roomId))
    : state.rooms
  return { ...state, rooms, messagesByRoom: { ...state.messagesByRoom, [roomId]: next } }
}

function snapshot(data, userId) {
  const { rooms, people, more } = data
  const directory = new Map()
  for (const person of people) {
    person.photo = photoUrl(person.photoKey)
    directory.set(person.id, person)
  }
  for (const room of rooms) {
    if (room.employee) room.employee = directory.get(room.employee.id) ?? room.employee
    for (const member of room.members) member.photo = directory.get(member.userId)?.photo
  }
  const messagesByRoom = {}
  for (const message of data.items) {
    const list = messagesByRoom[message.roomId] ??= []
    list.push(display(message, userId))
  }
  const lastId = room => messagesByRoom[room.id]?.at(-1)?.id ?? 0
  rooms.sort((a, b) => lastId(b) - lastId(a))
  return { rooms, people, messagesByRoom, more }
}

export function useChat(userId, companyId, endSession) {
  const [state, setState] = useState(empty)
  const [counts, setCounts] = useState({})
  const [status, setStatus] = useState('연결 중')
  const ref = useRef(null)
  const loggingOut = useRef(false)
  const markRead = useCallback((roomId, membershipId, messageId) => {
    const socket = ref.current
    if (!socket?.connected) return
    socket.timeout(10000).emit('chat:read', { roomId, membershipId, messageId }, (err, result) => {
      if (socket !== ref.current || !socket.connected) return
      if (err) socket.disconnect().connect()
      else if (result.ok) setState(prev => applyChange(prev, result, userId))
      else notify(result.error)
    })
  }, [userId])

  async function logout() {
    if (loggingOut.current) return
    loggingOut.current = true
    try {
      const response = await fetch(serverUrl + '/auth/logout', { method: 'POST', credentials: 'include' })
      if (!response.ok) throw new Error()
      endSession()
    } catch {
      loggingOut.current = false
      if (!ref.current?.connected) ref.current?.connect()
      notify('로그아웃에 실패했습니다. 다시 시도해 주세요.')
    }
  }

  useEffect(() => {
    if (!userId) return
    const socket = io(serverUrl, { withCredentials: true, auth: { userId, companyId }, autoConnect: false })
    ref.current = socket
    let version = 0
    let pending = null
    let retry
    let countTimer
    let importing = false
    let countVersion = 0
    // 전송·삭제·읽음이 겹칠 때 오래된 응답이 새 카운트를 덮지 않도록 한다.
    const refreshCounts = () => {
      const seq = ++countVersion
      clearTimeout(countTimer)
      countTimer = setTimeout(async () => {
        if (!socket.connected) return
        const result = await socket.timeout(10000).emitWithAck('chat:counts', {}).catch(() => null)
        if (seq !== countVersion || !socket.connected) return
        if (result?.ok) setCounts(result.counts)
        else countTimer = setTimeout(refreshCounts, 3000)
      }, 80)
    }
    const expired = () => {
      if (loggingOut.current) return
      notify('세션이 종료되었습니다. 다시 로그인해 주세요.')
      endSession()
    }
    async function sync() {
      clearTimeout(retry)
      const current = ++version
      pending = []
      try {
        const data = await socket.timeout(12000).emitWithAck('chat:sync', {})
        if (current !== version) return
        if (!data.ok) throw new Error(data.error)
        const next = snapshot(data, userId)
        // 조회 중 수신한 이벤트를 DB 스냅샷에 ID 기준으로 병합한다.
        setState(pending.reduce((s, event) => applyChange(s, event, userId), next))
        refreshCounts()
        if (!importing) {
          importing = true
          importReadMarkers(socket, next.rooms, companyId, userId)
        }
        setStatus('온라인')
      } catch {
        if (current !== version) return
        setStatus('동기화 재시도 중')
        retry = setTimeout(sync, 4000)
      } finally {
        if (current === version) pending = null
      }
    }
    const refreshSchedule = () => window.dispatchEvent(new Event('schedule:changed'))
    socket.on('connect', () => { sync(); refreshSchedule() })
    socket.on('schedule:changed', shared => {
      if (shared) sync()
      refreshSchedule()
    })
    socket.on('rooms:changed', sync)
    socket.on('profile:changed', sync)
    const refreshSignups = () => window.dispatchEvent(new Event('signup:changed'))
    socket.on('signup:changed', refreshSignups)
    socket.on('connect', refreshSignups)
    const refreshLogo = () => window.dispatchEvent(new Event('logo:changed'))
    socket.on('logo:changed', refreshLogo)
    socket.on('connect', refreshLogo)
    const changed = event => {
      pending?.push(event)
      setState(prev => applyChange(prev, event, userId))
      if (event.receipt ? event.receipt.userId === userId : event.action !== 'edit') refreshCounts()
      // 다른 사람이 새로 보낸 메시지만 화면 알림으로 알려요.
      if (event.action === 'send' && event.message.userId !== userId) {
        window.dispatchEvent(new CustomEvent('chat:incoming', { detail: event }))
      }
    }
    socket.on('message:changed', changed)
    socket.on('chat:read', changed)
    socket.on('connect_error', error => {
      if (error.message === 'SESSION_EXPIRED') expired()
      else setStatus('재연결 중')
    })
    socket.on('disconnect', reason => {
      importing = false
      clearTimeout(countTimer)
      version++
      clearTimeout(retry)
      pending = null
      if (reason === 'io server disconnect') expired()
      else setStatus('재연결 중')
    })
    socket.connect()
    return () => {
      version++
      clearTimeout(countTimer)
      clearTimeout(retry)
      ref.current = null
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [userId, companyId, endSession])

  async function request(event, payload) {
    const socket = ref.current
    if (!socket?.connected) {
      notify('채팅 서버에 연결한 뒤 다시 시도해 주세요.')
      return
    }
    try {
      const result = await socket.timeout(15000).emitWithAck(event, payload)
      if (socket !== ref.current) return
      if (result.ok) return result
      notify(result.error)
    } catch {
      if (socket === ref.current) {
        notify('요청 결과를 확인하지 못했습니다. 대화 내역을 확인해 주세요.')
        socket.disconnect().connect()
      }
    }
  }

  async function loadOlder(room) {
    const before = state.messagesByRoom[room.id]?.[0]?.id
    const result = await request('chat:history', { roomId: room.id, before })
    if (!result) return
    setState(prev => {
      if (!prev.rooms.some(r => r.membershipId === room.membershipId)) return prev
      const list = prev.messagesByRoom[room.id] ?? []
      if (list[0]?.id !== before) return prev
      return {
        ...prev,
        more: result.more.length ? prev.more : prev.more.filter(id => id !== room.id),
        messagesByRoom: { ...prev.messagesByRoom,
          [room.id]: [...result.items.map(m => display(m, userId)), ...list] },
      }
    })
  }

  return { ...state, counts, markRead, status, request, loadOlder, logout }
}
