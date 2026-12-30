import { useState } from 'react'

// 사진이 없거나 불러오지 못하면 대신 보여줄 글자(children)를 표시해요.
const Photo = ({ src, children }) => {
  const [broken, setBroken] = useState('')
  return src && src !== broken
    ? <img src={src} alt="" onError={() => setBroken(src)} />
    : children
}

export default Photo
