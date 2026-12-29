import { request } from '../api/request'
import { serverUrl } from '../api/server'

const key = user => 'workfit.profile.v1.' + user.companyId + '.' + user.id
export const photoUrl = key => key ? serverUrl + '/api/profile/images/' + encodeURIComponent(key) : ''

function fields(value) {
  const text = (field, limit) => typeof field === 'string' ? field.trim().slice(0, limit) : ''
  return {
    displayName: text(value.displayName, 20),
    contactEmail: text(value.contactEmail, 200),
    statusText: text(value.statusText, 60),
    photo: typeof value.photo === 'string' && value.photo.startsWith('data:image/jpeg;base64,') ? value.photo : '',
  }
}

export function loadProfile(user) {
  try { return fields(JSON.parse(localStorage.getItem(key(user))) || {}) }
  catch { return fields({}) }
}

export async function saveProfile(user, draft) {
  const { displayName, contactEmail, statusText, photo } = draft
  const saved = await request('profile', 'PUT', {
    displayName, contactEmail, statusText,
    photo: photo?.startsWith('data:') ? photo : photo ? undefined : null,
  })
  try { localStorage.removeItem(key(user)) } catch { /* 서버 저장은 완료됨 */ }
  return { ...saved, photo: photoUrl(saved.photoKey) }
}

export async function resizePhoto(file) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('5MB 이하의 JPG, PNG, WebP 사진을 선택해 주세요.')
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const ctx = canvas.getContext('2d')
    const size = Math.min(image.naturalWidth, image.naturalHeight)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0,0,256,256)
    ctx.drawImage(image,(image.naturalWidth-size)/2,(image.naturalHeight-size)/2,size,size,0,0,256,256)
    return canvas.toDataURL('image/jpeg', 0.88)
  } catch { throw new Error('사진을 읽지 못했어요. 다른 사진을 선택해 주세요.') }
  finally { URL.revokeObjectURL(url) }
}
