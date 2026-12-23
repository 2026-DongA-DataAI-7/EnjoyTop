// HTTP로 접속하는 사내망에서는 randomUUID를 지원하지 않는 브라우저가 있다.
export function localId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
}
