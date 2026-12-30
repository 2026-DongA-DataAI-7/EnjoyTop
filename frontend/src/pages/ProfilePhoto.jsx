import { useState } from 'react'

// 실패한 URL은 다시 요청하지 않고, 기존 이름 첫 글자를 표시한다.
export default function ProfilePhoto({ src, fallback, alt = '' }) {
  const [failed, setFailed] = useState(null)
  if (!src || failed === src) return fallback
  return <img src={src} alt={alt} onError={() => setFailed(src)} />
}
