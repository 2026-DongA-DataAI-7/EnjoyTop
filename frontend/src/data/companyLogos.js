import enjoyIcon from '../assets/logos/enjoy-icon.svg'
import enjoyWordmark from '../assets/logos/enjoy-wordmark.png'
import topIcon from '../assets/logos/top-icon.svg'
import topWordmark from '../assets/logos/top-wordmark.png'

// 회사 코드별 로고예요. 회사를 추가할 때는 assets/logos에 이미지를 넣고 여기에 한 줄을 더해요.
// height는 글자 로고의 화면 높이(px)예요.
const logos = {
  TOP: { name: 'TOP', icon: topIcon, wordmark: topWordmark, height: 18 },
  ENJOY: { name: 'ENJOY', icon: enjoyIcon, wordmark: enjoyWordmark, height: 18 },
}

// 등록된 로고가 없으면 undefined를 돌려주고, 화면은 WORKFIT 로고를 보여줘요.
export const companyLogo = (code) => {
  const key = String(code ?? '').trim().toUpperCase()
  return Object.hasOwn(logos, key) ? logos[key] : undefined
}

// 로고 전체가 보이도록 비율과 투명 배경을 유지한 채 줄여요. 크기 제한은 backend/companyLogo.js와 같아요.
export async function resizeLogo(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('5MB 이하의 JPG, PNG, WebP 이미지를 선택해 주세요.')
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { naturalWidth, naturalHeight } = image
    const scale = Math.min(1, 480 / naturalWidth, 128 / naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } catch { throw new Error('이미지를 읽지 못했어요. 다른 파일을 선택해 주세요.') }
  finally { URL.revokeObjectURL(url) }
}
