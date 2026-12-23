import city from '../assets/chat-bg-urban.jpg'

export function backgroundStyle({ urban, wallpaper, transparency = 40 }) {
  if (!urban) return { backgroundImage: 'none' }
  const white = 'rgba(255,255,255,' + transparency / 100 + ')'
  return {
    backgroundImage: 'linear-gradient(' + white + ',' + white + '), url("' + (wallpaper || city) + '")',
    backgroundPosition: wallpaper ? 'center' : 'center top',
    backgroundSize: wallpaper ? '100% 100%, cover' : '100% 100%, 100% 165%',
    backgroundRepeat: 'no-repeat'
  }
}

export async function loadBackground(file) {
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('10MB 이하의 JPG, PNG, WebP 파일을 선택해 주세요.')
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const photo = canvas.toDataURL('image/jpeg', 0.8)
    if (!photo.startsWith('data:image/jpeg;base64,')) throw new Error()
    return photo
  } catch {
    throw new Error('이미지를 읽지 못했어요. 다른 사진을 선택해 주세요.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
