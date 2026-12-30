import { useState } from 'react'

// 내 프로필의 큰 동그라미. 사진이 없거나 불러오지 못하면 이름 전체를 보여줘요.
const ProfileAvatar = ({ photo, name, alt = '' }) => {
  const [brokenPhoto, setBrokenPhoto] = useState('')
  return (
    <span className="account-avatar">
      {photo && photo !== brokenPhoto
        ? <img src={photo} alt={alt} onError={() => setBrokenPhoto(photo)} />
        : <span className="account-avatar-name" style={{ '--name-length': name.length }}>{name}</span>}
    </span>
  )
}

export default ProfileAvatar
