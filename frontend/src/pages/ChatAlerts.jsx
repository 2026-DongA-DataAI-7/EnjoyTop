import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { messagePreview } from '../data/messages'
import { askDesktop, desktopState, rememberAsked, shouldAskDesktop, showDesktop } from '../data/desktopNotice'
import { notify } from '../data/feedback'
import Photo from './Photo'
import '../styles/ChatAlerts.css'

const SHOW_MS = 5000
const MAX_ALERTS = 3

// 새 메시지가 오면 오른쪽 아래에 잠깐 뜨는 알림이에요. 안 읽은 개수는 왼쪽 메뉴의 숫자로 계속 남아요.
export default function ChatAlerts({ rooms, people, openRoomId, onOpen }) {
  const [alerts, setAlerts] = useState([])
  const [asking, setAsking] = useState(shouldAskDesktop)

  const describe = (roomId, message) => {
    const sender = people.find(person => person.id === message.userId)
    const room = rooms.find(item => item.id === roomId)
    return {
      name: message.senderName || sender?.name || '새 메시지',
      photo: sender?.photo,
      roomName: room?.type === 'group' ? room.name : '',
      text: messagePreview(message),
    }
  }
  // 메시지가 도착했을 때 가장 최근 화면 상태를 쓰기 위한 값
  const latest = useRef({})
  useEffect(() => { latest.current = { openRoomId, onOpen, describe } })

  // 방을 열면 그 방에서 떠 있던 알림을 치워요.
  const [lastRoomId, setLastRoomId] = useState(openRoomId)
  if (lastRoomId !== openRoomId) {
    setLastRoomId(openRoomId)
    setAlerts(alerts.filter(item => item.roomId !== openRoomId))
  }

  useEffect(() => {
    const add = ({ detail: { roomId, message } }) => {
      const { name, photo, roomName, text } = latest.current.describe(roomId, message)
      showDesktop({
        title: roomName ? `${name} · ${roomName}` : name, body: text, icon: photo,
        tag: 'workfit-room-' + roomId, onClick: () => latest.current.onOpen(roomId),
      })
      // 지금 보고 있는 방의 메시지는 화면 안에서 알리지 않아요.
      if (roomId === latest.current.openRoomId) return
      // 같은 방에서 이어서 오면 가장 최근 메시지로 바꿔요.
      setAlerts(prev => [...prev.filter(item => item.roomId !== roomId), { roomId, message }].slice(-MAX_ALERTS))
    }
    window.addEventListener('chat:incoming', add)
    return () => window.removeEventListener('chat:incoming', add)
  }, [])

  const close = messageId => setAlerts(prev => prev.filter(item => item.message.id !== messageId))

  const finishAsking = async accept => {
    rememberAsked()
    setAsking(false)
    if (!accept) return
    const state = desktopState() === 'granted' ? 'granted' : await askDesktop()
    notify(state === 'granted' ? '윈도우 알림을 켰어요.' : '윈도우 알림이 꺼져 있어요. 환경설정에서 다시 켤 수 있어요.')
  }

  return (
    <div className="chat-alerts" role="status" aria-label="새 채팅 알림">
      {asking && (
        <article className="chat-alert chat-alert-ask">
          <strong>윈도우 알림을 켤까요?</strong>
          <p>브라우저를 최소화해도 새 채팅을 알려드려요.</p>
          <div>
            <button type="button" onClick={() => finishAsking(false)}>나중에</button>
            <button type="button" className="primary-button" onClick={() => finishAsking(true)}>알림 켜기</button>
          </div>
        </article>
      )}
      {alerts.map(({ roomId, message }) => (
        <ChatAlert
          key={message.id}
          {...describe(roomId, message)}
          onOpen={() => { close(message.id); onOpen(roomId) }}
          onClose={() => close(message.id)}
        />
      ))}
    </div>
  )
}

function ChatAlert({ name, photo, roomName, text, onOpen, onClose }) {
  const [paused, setPaused] = useState(false)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })

  // 마우스를 올려 두거나 다른 탭을 보는 동안에는 사라지지 않아요.
  useEffect(() => {
    if (paused) return
    let timer
    const start = () => {
      clearTimeout(timer)
      if (!document.hidden) timer = setTimeout(() => closeRef.current(), SHOW_MS)
    }
    start()
    document.addEventListener('visibilitychange', start)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', start)
    }
  }, [paused])

  return (
    <article className="chat-alert" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <button type="button" className="chat-alert-open" onClick={onOpen}>
        <span className="account-avatar" aria-hidden="true">
          <Photo src={photo}>{name.slice(0, 1)}</Photo>
        </span>
        <span className="chat-alert-text">
          <strong>{name}{roomName && <small>{roomName}</small>}</strong>
          <span>{text}</span>
        </span>
      </button>
      <button type="button" className="chat-alert-close" aria-label="알림 닫기" onClick={onClose}>
        <X size={16} aria-hidden="true" />
      </button>
    </article>
  )
}
