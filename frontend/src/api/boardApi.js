import { request } from './request'

// 댓글을 바꾸면 comments가 포함된 게시글 전체를 돌려받아요.
const createBoardApi = (section = 'board') => {
  if (!['board', 'celebrations', 'condolences'].includes(section)) throw new Error('잘못된 게시판입니다.')
  const call = (path = '', ...args) => request('boards/' + section + path, ...args)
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
