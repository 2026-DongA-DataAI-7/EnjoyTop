import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { findNearby } from '../api/nearbyRestaurants'
import '../styles/NearbyRestaurants.css'

const tabs = [['food', '음식점'], ['cafe', '카페']]

const NearbyRestaurants = ({ draft, onPick, limit }) => {
  const dialog = useRef(null)
  const request = useRef(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('food')

  useEffect(() => () => request.current?.abort(), [])

  const search = async () => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const next = await findNearby(controller.signal)
      if (!controller.signal.aborted) setResult(next)
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err.constructor === Error ? err.message : '지도에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.')
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  const pick = (place) => {
    const text = [draft, place.name + ' 어때요? ' + place.url].filter(Boolean).join(' ')
    if (text.length > limit) {
      setError('메시지가 너무 길어요. 작성 중인 내용을 조금 줄여 주세요.')
      return
    }
    dialog.current.close()
    onPick(text)
  }

  return (
    <div className="food-tools">
      <button type="button" className="food-open" aria-haspopup="dialog" onClick={() => dialog.current.showModal()}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M4 3v5q0 4 4 4t4-4V3M8 3v18M20 21V3q-5 3-5 11h5" />
        </svg>
        주변 음식점 · 카페
      </button>
      <dialog ref={dialog} aria-labelledby="food-title" onClose={() => {
        request.current?.abort()
        setLoading(false)
        setResult(null)
        setError('')
      }}>
        <header>
          <h2 id="food-title">주변 음식점 · 카페</h2>
          <button type="button" aria-label="닫기" onClick={() => dialog.current.close()}><X size={18} aria-hidden="true" /></button>
        </header>
        <p>내 위치에서 직선거리 1km 이내의 음식점과 카페를 가까운 순서로 각각 최대 5곳 보여드려요.</p>
        <p>검색하면 위치를 소수점 둘째 자리로 반올림해 외부 지도 서비스(Overpass)에 보냅니다. 채팅에는 내 위치가 표시되지 않아요.</p>
        <button type="button" className="food-search" onClick={search} disabled={loading}>
          {loading ? '검색 중…' : result ? '다시 검색' : '내 위치로 검색'}
        </button>
        <div className="food-tabs" role="group" aria-label="가게 종류">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        <div aria-live="polite">
          {result?.approximate && <p>위치 오차가 커서 실제 거리와 다를 수 있어요.</p>}
          {result && !result[tab].length && <p>근처에 등록된 {tab === 'cafe' ? '카페가' : '음식점이'} 없어요.</p>}
          {result?.[tab].map((place) => (
            <div className="food-row" key={place.url}>
              <div>
                <strong>{place.name}</strong>
                <small>{place.type} · 약 {place.meters}m</small>
              </div>
              <a href={place.url} target="_blank" rel="noreferrer">지도</a>
              <button type="button" onClick={() => pick(place)}>입력칸에 넣기</button>
            </div>
          ))}
        </div>
        <footer><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></footer>
      </dialog>
    </div>
  )
}

export default NearbyRestaurants
