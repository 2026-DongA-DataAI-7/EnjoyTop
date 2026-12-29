const radians = (value) => value * Math.PI / 180
const distance = (a, b) => {
  const x = radians(b.lon - a.lon) * Math.cos(radians((a.lat + b.lat) / 2))
  const y = radians(b.lat - a.lat)
  return Math.round(6371000 * Math.hypot(x, y))
}

const getLocation = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) {
    reject(new Error('위치를 사용할 수 없어요. HTTPS 또는 localhost에서 열어 주세요.'))
    return
  }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy }),
    (error) => reject(new Error(error.code === 1
      ? '위치 권한이 꺼져 있어요. 브라우저의 사이트 설정에서 허용해 주세요.'
      : '위치를 확인하지 못했어요. 기기의 위치 설정을 확인해 주세요.')),
    { maximumAge: 60000, timeout: 10000, enableHighAccuracy: false }
  )
})

// 지도의 가게 종류를 화면의 분류와 이름으로 바꿔요.
const kinds = {
  restaurant: ['food', '음식점'],
  fast_food: ['food', '간편식'],
  cafe: ['cafe', '카페'],
}

// 가까운 순서로 정렬하고, 같은 가게가 겹치면 하나만 남겨 최대 5곳을 골라요.
const nearest = (places) => {
  const unique = []
  for (const place of places.sort((a, b) => a.meters - b.meters)) {
    if (!unique.some((p) => p.name === place.name && distance(p.point, place.point) < 30)) unique.push(place)
    if (unique.length === 5) break
  }
  return unique
}

// 음식점과 카페를 한 번에 검색해요.
const findNearby = async (signal) => {
  const here = await getLocation()
  signal.throwIfAborted()
  // 검색 범위의 중심은 반올림하고 실제 위치와의 거리는 기기에서 계산합니다.
  const center = [here.lat.toFixed(2), here.lon.toFixed(2)].join(',')
  const data = '[out:json][timeout:15];nwr["amenity"~"^(restaurant|fast_food|cafe)$"]["name"](around:2000,' + center + ');out center;'
  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    credentials: 'omit', referrerPolicy: 'no-referrer', body: new URLSearchParams({ data }),
  })
  if (!response.ok) throw new Error('지도 검색이 지연되고 있어요. 잠시 후 다시 시도해 주세요.')
  const result = await response.json()
  if (result.remark || !Array.isArray(result.elements)) throw new Error('검색 결과를 불러오지 못했어요.')
  const places = { food: [], cafe: [] }
  for (const element of result.elements) {
    const point = element.center ?? element
    const tags = element.tags ?? {}
    const name = (tags['name:ko'] || tags.name || '').trim()
    const [group, type] = kinds[tags.amenity] ?? []
    if (!group || !name || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) continue
    if (!['node', 'way', 'relation'].includes(element.type) || !Number.isSafeInteger(element.id)) continue
    const meters = distance(here, point)
    if (meters > 1000) continue
    const url = 'https://www.openstreetmap.org/' + element.type + '/' + element.id
    places[group].push({ name, meters, url, type, point })
  }
  return { food: nearest(places.food), cafe: nearest(places.cafe), approximate: here.accuracy > 300 }
}

export { findNearby }
