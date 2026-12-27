import { serverUrl } from './server'

// 로그인 쿠키로 서버 API를 부르고, 실패하면 서버가 보낸 안내 문장으로 오류를 내요.
export async function request(path, method = 'GET', body) {
  const response = await fetch(serverUrl + '/api/' + path, {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'X-Workfit-Request': '1',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 204) return
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.message || '요청을 처리하지 못했어요.')
  if (data == null) throw new Error('서버의 응답을 확인해 주세요.')
  return data
}

// 서버가 꺼졌을 때 나오는 브라우저의 영어 오류를 알아보기 쉽게 바꿔요.
export const problemText = (error) => error instanceof TypeError || error instanceof DOMException
  ? '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.'
  : error.message || '요청을 처리하지 못했어요.'
