import { useState } from 'react'
import '../styles/ChatSearch.css'

function findMatches(rooms, history, query) {
  const names = []
  const hits = []
  const term = query.trim().toLowerCase()
  if (!term) return { names, hits }
  for (const room of rooms) {
    const title = room.name || room.employee?.name || '채팅방'
    if ([title, room.employee?.name].some(value => value?.toLowerCase().includes(term))) {
      names.push({ id: room.id, title })
    }
    for (const item of history[room.id] ?? []) {
      if (Number(item.status) === 2 || item.deletedAt || item.id == null) continue
      const addMatch = (value, fileId) => {
        const start = value?.toLowerCase().indexOf(term) ?? -1
        if (start >= 0) hits.push({ room: room.id, title, item, value, start, fileId })
      }
      addMatch(item.text)
      for (const file of item.attachments ?? []) addMatch(file.name, file.id)
    }
  }
  hits.reverse().sort((a,b) => (Date.parse(b.item.sentAt) || 0) - (Date.parse(a.item.sentAt) || 0))
  return { names, hits }
}

const ChatSearch = ({ rooms, history, onOpen, children }) => {
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(30)
  const { names, hits } = findMatches(rooms, history, query)
  const term = query.trim()
  const open = (id, messageId, fileId) => {
    setQuery('')
    onOpen(id, messageId, fileId)
  }
  return <>
    <div className="chat-search">
      <input type="search" aria-label="채팅방, 메시지, 파일 검색" placeholder="채팅방 · 메시지 · 파일 검색"
        value={query} onChange={event => { setQuery(event.target.value); setLimit(30) }}
        onKeyDown={event => { if (event.key === 'Escape') setQuery('') }} />
    </div>
    {!term ? children : <section className="chat-results" aria-label="검색 결과">
      <p role="status">채팅방 {names.length}개 · 메시지 및 첨부파일 {hits.length}건</p>
      {!names.length && !hits.length && <p>검색 결과가 없어요.</p>}
      {names.map(room => <button type="button" key={room.id} onClick={() => open(room.id)}>
        <strong>{room.title}</strong> 열기
      </button>)}
      {hits.length > 0 && <h3>메시지 · 첨부파일</h3>}
      {hits.slice(0, limit).map(({ room, title, item, value, start, fileId }) => {
        const end = start + term.length
        return <button key={[room, item.id, fileId].join(':')} type="button" onClick={() => open(room, item.id, fileId)}>
          <strong>{title}</strong> <small>{fileId != null && '첨부파일 · '}{item.time}</small>
          <span>{start > 16 && '…'}{value.slice(Math.max(0, start - 16), start)}
            <mark>{value.slice(start, end)}</mark>{value.slice(end, end + 38)}{value.length > end + 38 && '…'}</span>
        </button>
      })}
      {hits.length > limit && <button type="button" onClick={() => setLimit(limit + 30)}>더 보기</button>}
    </section>}
  </>
}
export default ChatSearch
