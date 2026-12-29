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
