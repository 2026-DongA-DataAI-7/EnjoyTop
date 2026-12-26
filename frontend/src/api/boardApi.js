import { localId } from '../data/localId'
// 주소를 지정하면 서버만 사용해요. 서버 오류가 나도 로컬에 따로 저장하지 않아요.
const endpoint = (import.meta.env.VITE_BOARD_API_URL || '').trim().replace(/\/+$/, '')
const isLocalBoard = !endpoint

const request = async (path = '', method = 'GET', body) => {
  const response = await fetch(endpoint + path, {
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
  if (data == null) throw new Error('게시판 API 주소와 응답을 확인해 주세요.')
  return data
}

// 서버 모드에서는 댓글 변경 후 comments가 포함된 게시글 전체를 반환해요.
const serverBoard = (prefix) => {
  const call = (path = '', ...args) => request(prefix + path, ...args)
  return {
    addComment: (id, content) => call('/' + id + '/comments', 'POST', { content }),
    editComment: (id, cid, content) => call('/' + id + '/comments/' + cid, 'PUT', { content }),
    removeComment: (id, cid) => call('/' + id + '/comments/' + cid, 'DELETE'),
    list: () => call(),
    read: (id) => call('/' + id),
    create: (draft) => call('', 'POST', draft),
    update: (post, draft) => call('/' + post.id, 'PUT', { ...draft, version: post.version }),
    remove: (post) => call('/' + post.id, 'DELETE', { version: post.version }),
  }
}

// 개발용 IndexedDB. 한 브라우저에서도 조직 코드별로 글을 구분해요.
const resultOf = (operation) => new Promise((resolve, reject) => {
  operation.onsuccess = () => resolve(operation.result)
  operation.onerror = () => reject(operation.error)
})

const openStore = async (code, mode, operation) => {
  if (!code) throw new Error('먼저 조직에 로그인해 주세요.')
  if (!window.indexedDB) throw new Error('브라우저의 사이트 데이터 저장을 허용해 주세요.')

  const opening = window.indexedDB.open('workfit.board.' + code, 1)
  opening.onupgradeneeded = () => {
    opening.result.createObjectStore('posts', { keyPath: 'id', autoIncrement: true })
  }

  const db = await resultOf(opening)
  try {
    const tx = db.transaction('posts', mode)
    const committed = new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error || new Error('글을 저장하지 못했어요.'))
    })
    const [result] = await Promise.all([operation(tx.objectStore('posts')), committed])
    return result
  } finally {
    db.close()
  }
}

const localBoard = (code, user) => {
  const withStore = (mode, operation) => openStore(code, mode, operation)
  const present = (post) => ({
    ...post, canManage: post.authorId === user.id,
    comments: (post.comments ?? []).map((item) => ({ ...item, canManage: item.authorId === user.id })),
  })

  const find = async (store, id) => {
    const post = await resultOf(store.get(id))
    if (!post) throw new Error('이미 삭제된 글이에요. 목록을 새로고침해 주세요.')
    return post
  }

  const change = (selected, draft) => withStore('readwrite', async (store) => {
    const post = await find(store, selected.id)
    if (post.authorId !== user.id) throw new Error('작성자만 변경할 수 있어요.')
    if (post.version !== selected.version) {
      throw new Error('다른 창에서 수정한 글이에요. 목록에서 다시 열어 주세요.')
    }
    if (!draft) {
      await resultOf(store.delete(post.id))
      return
    }
    const next = {
      ...post, title: draft.title, content: draft.content,
      updatedAt: new Date().toISOString(), version: post.version + 1,
    }
    await resultOf(store.put(next))
    return present(next)
  })

  // 댓글을 바꿀 때는 최신 게시글을 다시 읽어 다른 창에서 저장한 내용도 유지해요.
  const changeComment = (postId, commentId, value) => withStore('readwrite', async (store) => {
    const post = await find(store, postId)
    const comments = post.comments ?? []
    const target = comments.find((item) => item.id === commentId)
    if (commentId != null && (!target || target.authorId !== user.id)) {
      throw new Error('본인이 작성한 댓글만 변경할 수 있어요.')
    }
    if (value == null) {
      post.comments = comments.filter((item) => item.id !== commentId)
    } else {
      const content = value.trim()
      if (!content || content.length > 500) throw new Error('댓글은 1~500자로 입력해 주세요.')
      const now = new Date().toISOString()
      post.comments = target
        ? comments.map((item) => item.id === commentId ? { ...item, content, updatedAt: now } : item)
        : [...comments, {
            id: localId(), authorId: user.id, authorName: user.name, content, createdAt: now,
          }]
    }
    await resultOf(store.put(post))
    return present(post)
  })

  return {
    addComment: (id, content) => changeComment(id, null, content),
    editComment: (id, commentId, content) => changeComment(id, commentId, content),
    removeComment: (id, commentId) => changeComment(id, commentId, null),
    list: () => withStore('readonly', async (store) => {
      const posts = await resultOf(store.getAll())
      return posts.reverse().map(present)
    }),
    read: (id) => withStore('readonly', async (store) => present(await find(store, id))),
    create: (draft) => withStore('readwrite', async (store) => {
      const post = {
        title: draft.title, content: draft.content,
        authorId: user.id, authorName: user.name,
        createdAt: new Date().toISOString(), updatedAt: null, version: 1,
      }
      const id = await resultOf(store.add(post))
      return present({ ...post, id })
    }),
    update: (post, draft) => change(post, draft),
    remove: (post) => change(post, null),
  }
}

const createBoardApi = (code, user, section = 'board') => {
  if (!['board', 'celebrations', 'condolences'].includes(section)) throw new Error('잘못된 게시판입니다.')
  if (!isLocalBoard) return serverBoard(section === 'board' ? '' : '/sections/' + section)
  return localBoard(!code || section === 'board' ? code : section + ':' + code, user)
}

export { createBoardApi, isLocalBoard }
