import { serverUrl } from './server'

const request = async (path, method = 'GET', body) => {
  const response = await fetch(serverUrl + '/api/boards/' + path, {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'X-Workfit-Board': '1',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 204) return
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.message || '요청을 처리하지 못했어요.')
  if (data == null) throw new Error('게시판 서버의 응답을 확인해 주세요.')
  return data
}

// 댓글을 바꾸면 comments가 포함된 게시글 전체를 돌려받아요.
const createBoardApi = (section = 'board') => {
  if (!['board', 'celebrations', 'condolences'].includes(section)) throw new Error('잘못된 게시판입니다.')
  const call = (path = '', ...args) => request(section + path, ...args)
  return {
    addComment: (id, content) => call('/' + id + '/comments', 'POST', { content }),
    editComment: (id, commentId, content) => call('/' + id + '/comments/' + commentId, 'PUT', { content }),
    removeComment: (id, commentId) => call('/' + id + '/comments/' + commentId, 'DELETE'),
    list: () => call(),
    read: (id) => call('/' + id),
    create: (draft) => call('', 'POST', draft),
    update: (post, draft) => call('/' + post.id, 'PUT', { ...draft, version: post.version }),
    remove: (post) => call('/' + post.id, 'DELETE', { version: post.version }),
  }
}

export { createBoardApi }
