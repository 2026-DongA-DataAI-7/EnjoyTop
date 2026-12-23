import { useState } from 'react'
import ChatSearch from './ChatSearch'
import '../styles/RoomPicker.css'

function roomKey(room) {
  return room.employee ? 'person-' + room.employee.id : 'group-' + room.id
}

function orderRooms(rooms, prefs, favoritesOnly) {
  const list = rooms.filter(room => !favoritesOnly || prefs[roomKey(room)]?.star)
  return list.sort((a,b) => (prefs[roomKey(b)]?.pin || 0) - (prefs[roomKey(a)]?.pin || 0))
}

function readPrefs(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    if (value && typeof value === 'object' && !Array.isArray(value)) return value
  } catch { /* Storage may be disabled. */ }
  return {}
}

const RoomPicker = ({ user, rooms, history, onOpen, children }) => {
  const storage = 'workfit.roomPrefs.v1.' + user.companyId + '.' + user.id
  const [prefs, setPrefs] = useState(() => readPrefs(storage))
  const [favorites, setFavorites] = useState(false)
  const [failed, setFailed] = useState(false)
  const list = orderRooms(rooms, prefs, favorites)
  const count = rooms.filter(room => prefs[roomKey(room)]?.star).length

  const toggle = (key, field) => {
    const item = { ...prefs[key] }
    if (item[field]) delete item[field]
    else item[field] = field === 'pin' ? 1 + Object.values(prefs).reduce((max, entry) => Math.max(max, entry?.pin || 0), 0) : true
    const next = { ...prefs, [key]: item }
    if (!item.pin && !item.star) delete next[key]
    setPrefs(next)
    try {
      localStorage.setItem(storage, JSON.stringify(next))
      setFailed(false)
    } catch { setFailed(true) }
  }

  return <>
    <div className="room-filters" role="group" aria-label="채팅 목록 필터">
      <button type="button" aria-pressed={!favorites} onClick={() => setFavorites(false)}>전체 {rooms.length}</button>
      <button type="button" aria-pressed={favorites} onClick={() => setFavorites(true)}>즐겨찾기 {count}</button>
    </div>
    {failed && <p className="picker-info" role="alert">현재 화면에서만 설정이 유지돼요.</p>}
    <ChatSearch rooms={list} history={history} onOpen={onOpen}>
      {favorites && !count && <p className="picker-info">전체 목록에서 별을 누르면 여기에 표시돼요.</p>}
      {list.map(room => {
        const key = roomKey(room)
        const title = room.name || room.employee?.name || '채팅방'
        return <div key={room.id} className="picker-row">
          {children(room)}
          <div className="picker-actions">
            {['pin', 'star'].map(field => {
              const active = Boolean(prefs[key]?.[field])
              const label = (field === 'pin' ? '상단 고정' : '즐겨찾기') + (active ? ' 해제' : '')
              return <button key={field} type="button" title={label} aria-label={title + ' ' + label}
                aria-pressed={active} onClick={() => toggle(key, field)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'}
                  stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
                  <path d={field === 'pin' ? 'M7 3h10l-2 3v5l4 4H5l4-4V6z M12 15v7' : 'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z'} />
                </svg>
              </button>
            })}
          </div>
        </div>
      })}
    </ChatSearch>
  </>
}
export default RoomPicker
