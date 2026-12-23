// 개발 서버에서는 Express에 직접 연결하고, 배포 빌드는 페이지와 같은 주소를 쓴다.
export const serverUrl = import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:3000' : window.location.origin)
