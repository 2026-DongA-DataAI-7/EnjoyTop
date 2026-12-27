import { notify, confirmAction } from '../data/feedback'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createBoardApi, isLocalBoard } from '../api/boardApi'
import '../styles/Board.css'

const pageSize = 8
const dateFormat = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Seoul',
})
const dateText = (date) => dateFormat.format(new Date(date))

const problemText = (error) => {
  if (error instanceof TypeError || error instanceof DOMException) {
    return isLocalBoard
      ? '브라우저의 저장 공간과 사이트 데이터 설정을 확인해 주세요.'
      : '게시판 서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.'
  }
  return error.message || '요청을 처리하지 못했어요.'
}

// 글쓰기와 수정에서 같은 입력 폼을 사용해요.
const PostForm = ({ post, busy, onSave, onCancel }) => {
  const [title, setTitle] = useState(post?.title ?? '')
  const [content, setContent] = useState(post?.content ?? '')
  const [warning, setWarning] = useState('')

  const submit = (event) => {
    event.preventDefault()
    if (!title.trim() || !content.trim()) {
      setWarning(!title.trim() ? '제목을 입력해 주세요.' : '내용을 입력해 주세요.')
      event.currentTarget.elements[!title.trim() ? 'title' : 'content'].focus()
      return
    }
    setWarning('')
    onSave({ title: title.trim(), content: content.trim() })
  }

  return (
    <form className="board-card board-form" onSubmit={submit}>
      <label htmlFor="postTitle">제목 <span>{title.length} / 120</span></label>
      <input id="postTitle" name="title" value={title} maxLength={120} disabled={busy}
        placeholder="제목을 입력해 주세요" onChange={(e) => setTitle(e.target.value)} />
      <label htmlFor="postContent">내용 <span>{content.length} / 5000</span></label>
      <textarea id="postContent" name="content" value={content} maxLength={5000} disabled={busy}
        placeholder="팀원들과 공유할 내용을 작성해 주세요" onChange={(e) => setContent(e.target.value)} />
      {warning && <p role="alert">{warning}</p>}
      <div className="board-actions">
        <button type="button" disabled={busy} onClick={onCancel}>취소</button>
        <button type="submit" className="board-primary" disabled={busy}>
          {busy ? '저장 중…' : post ? '수정 완료' : '등록'}
        </button>
      </div>
    </form>
  )
}

const CommentForm = ({ initial = '', hint = '댓글을 입력하세요', onSave, onCancel, busy }) => {
  const [value, setValue] = useState(initial)
  return (
    <form className="comment-form" onSubmit={async (event) => {
      event.preventDefault()
      if (!busy && value.trim() && await onSave(value.trim())) setValue('')
    }}>
      <textarea rows={2} aria-label={onCancel ? '댓글 수정' : '새 댓글'} maxLength={500}
        placeholder={hint} value={value} disabled={busy}
        onChange={(event) => setValue(event.target.value)} />
      <div>
        <small>{value.length} / 500</small>
        {onCancel && <button type="button" disabled={busy} onClick={onCancel}>취소</button>}
        <button type="submit" className="board-primary" disabled={busy || !value.trim()}>
          {onCancel ? '수정 완료' : '댓글 등록'}
        </button>
      </div>
    </form>
  )
}

const Comments = ({ post, api, onUpdate, hint }) => {
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const comments = post.comments ?? []
  const save = async (operation) => {
    if (saving) return false
    setSaving(true)
    setError('')
    try {
      const updated = await operation()
      if (updated?.id !== post.id || !Array.isArray(updated.comments)) {
        throw new Error('댓글 저장 응답을 확인해 주세요.')
      }
      onUpdate(updated)
      notify('댓글에 변경 사항을 반영했어요.')
      return true
    } catch (err) {
      setError(problemText(err))
      return false
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="post-comments" aria-label={post.title + ' 댓글'}>
      <h3 aria-live="polite">댓글 {comments.length}개</h3>
      {!comments.length && <p>첫 댓글을 남겨 보세요.</p>}
      {comments.map((item) => (
        <div className="comment-item" key={item.id}>
          <div className="comment-meta">
            <strong>{item.authorName}</strong>
            <time dateTime={item.createdAt}>{dateText(item.createdAt)}</time>
            {item.updatedAt && <small>수정됨</small>}
            {item.canManage && editing !== item.id && (
              <span>
                <button disabled={saving} type="button" onClick={() => setEditing(item.id)}>수정</button>
                <button disabled={saving} type="button" className="board-danger" onClick={async () => {
                  if (await confirmAction('이 댓글을 삭제할까요? 삭제한 댓글은 복구할 수 없어요.', '댓글 삭제')) {
                    save(() => api.removeComment(post.id, item.id))
                  }
                }}>삭제</button>
              </span>
            )}
          </div>
          {editing === item.id ? (
            <CommentForm initial={item.content} busy={saving} onCancel={() => setEditing(null)}
              onSave={async (text) => {
                if (await save(() => api.editComment(post.id, item.id, text))) setEditing(null)
              }} />
          ) : <p>{item.content}</p>}
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      <CommentForm hint={hint} busy={saving} onSave={(text) => save(() => api.addComment(post.id, text))} />
    </section>
  )
}

const BoardView = ({ currentUser, organizationCode, section, sectionTitle, initialPosts }) => {
  const api = useMemo(
    () => createBoardApi(organizationCode, currentUser, section),
    [organizationCode, currentUser, section]
  )
  const commentHint = {
    celebrations: '축하의 마음을 댓글로 남겨 주세요.',
    condolences: '위로의 마음을 댓글로 남겨 주세요.',
  }[section]
  const [expanded, setExpanded] = useState(null)
  const updatePost = (updated) => {
    setPosts((prev) => prev.map((item) => item.id === updated.id ? updated : item))
    setSelected((prev) => prev?.id === updated.id ? updated : prev)
  }
  const [posts, setPosts] = useState(initialPosts ?? [])
  const [selected, setSelected] = useState(null)
  const [view, setView] = useState('list')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(!initialPosts)
  const [error, setError] = useState('')
  const deleteDialog = useRef(null)
  const heading = useRef(null)

  useEffect(() => {
    let active = true
    api.list()
      .then((items) => { if (active) setPosts(items) })
      .catch((err) => { if (active) setError(problemText(err)) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [api])

  useEffect(() => {
    heading.current?.focus()
  }, [view])

  const moveTo = (next, message = '') => {
    setView(next)
    setError('')
    notify(message)
  }

  // 저장이 끝날 때까지 버튼을 잠그고, 실패하면 작성 중인 내용을 남겨요.
  const run = async (operation) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await operation()
    } catch (err) {
      setError(problemText(err))
    } finally {
      setBusy(false)
    }
  }

  const reload = () => run(async () => {
    setPosts(await api.list())
    notify('최신 목록을 불러왔어요.')
  })

  const [editFromList, setEditFromList] = useState(false)
  const openPost = (id, editing = false) => run(async () => {
    const post = await api.read(id)
    setSelected(post)
    setPosts((prev) => prev.map((item) => item.id === id ? post : item))
    setEditFromList(editing && Boolean(post.canManage))
    moveTo(editing && post.canManage ? 'edit' : 'detail')
  })

  const savePost = (draft) => run(async () => {
    if (view === 'edit') {
      const updated = await api.update(selected, draft)
      setPosts((prev) => prev.map((post) => post.id === updated.id ? updated : post))
      setSelected(updated)
      moveTo(editFromList ? 'list' : 'detail', '글을 수정했어요.')
    } else {
      const created = await api.create(draft)
      setPosts((prev) => [created, ...prev])
      setKeyword('')
      setPage(1)
      moveTo('list', '새 글을 등록했어요.')
    }
  })

  const removePost = () => run(async () => {
    if (!selected?.canManage) return
    deleteDialog.current.close()
    await api.remove(selected)
    setPosts((prev) => prev.filter((post) => post.id !== selected.id))
    setSelected(null)
    moveTo('list', '글을 삭제했어요.')
  })

  const query = keyword.trim().toLowerCase()
  const matches = posts.filter((post) =>
    post.title.toLowerCase().includes(query) || post.authorName.toLowerCase().includes(query)
  )
  const pageCount = Math.max(1, Math.ceil(matches.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const start = (currentPage - 1) * pageSize
  const titles = { list: sectionTitle, detail: '게시글', create: '글쓰기', edit: '글 수정' }

  return (
    <section className="board-page" aria-labelledby="boardTitle">
      <div className="board-wrap">
        <div className="board-heading">
          <h1 id="boardTitle" tabIndex={-1} ref={heading}>
            {titles[view]}
            {view === 'list' && <span>{posts.length}개</span>}
          </h1>
          {view === 'list' && (
            <button type="button" className="board-primary" disabled={busy}
              onClick={() => { setSelected(null); moveTo('create') }}>
              <span aria-hidden="true">＋</span> 글쓰기
            </button>
          )}
        </div>

        {error && <p role="alert">{error}</p>}

        {view === 'list' && (
          <div className="board-card" aria-busy={busy}>
            <div className="board-tools">
              <div className="board-search">
                <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
                  <circle cx="10.5" cy="10.5" r="7.25" />
                  <path d="m16 16 5 5" />
                </svg>
                <input type="search" aria-label="제목 또는 작성자 검색"
                  placeholder="제목 또는 작성자 검색" value={keyword}
                  onChange={(e) => { setKeyword(e.target.value); setPage(1) }} />
              </div>
              <button type="button" onClick={reload} disabled={busy}>새로고침</button>
            </div>

            {matches.length === 0 ? (
              <div className="board-empty">
                <svg aria-hidden="true" width="54" height="54" viewBox="0 0 48 48">
                  <path d="M12 5h16l9 9v26a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z" />
                  <path d="M27 5v10h10M17 23h13M17 30h9" />
                </svg>
                {busy ? <p>글을 불러오고 있어요.</p> : error ? (
                  <p>새로고침을 눌러 다시 시도해 주세요.</p>
                ) : query ? (
                  <>
                    <strong>검색 결과가 없어요.</strong>
                    <button type="button" onClick={() => setKeyword('')}>전체 글 보기</button>
                  </>
                ) : (
                  <>
                    <strong>아직 등록된 글이 없어요.</strong>
                    <p>글쓰기를 눌러 팀원들과 공유할 첫 글을 남겨 보세요.</p>
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="board-row board-columns" aria-hidden="true">
                  <span>번호</span><span>제목</span><span>댓글</span><span>작성자</span><span>등록일</span><span>관리</span>
                </div>
                <ul className="board-list">
                  {matches.slice(start, start + pageSize).map((post) => (
                    <li key={post.id}>
                      <div className="board-row">
                        <span className="board-number">{post.id}</span>
                        <button className="post-title" type="button" disabled={busy}
                          onClick={() => openPost(post.id)}>{post.title}</button>
                        <button type="button" className="comment-toggle" aria-expanded={expanded === post.id}
                          aria-label={post.title + (commentHint && !post.comments?.length ? ' 댓글 쓰기' : ' 댓글 ' + (post.comments?.length ?? 0) + '개')}
                          disabled={busy} onClick={() => setExpanded(expanded === post.id ? null : post.id)}>
                          {commentHint && !post.comments?.length ? '댓글 쓰기' : '댓글 ' + (post.comments?.length ?? 0)}
                        </button>
                        <span className="board-author">{post.authorName}</span>
                        <time dateTime={post.createdAt}>{dateText(post.createdAt)}</time>
                        <div className="post-actions">
                          {post.canManage && (
                            <>
                              <button type="button" disabled={busy} aria-label={post.title + ' 수정'}
                                onClick={() => openPost(post.id, true)}>수정</button>
                              <button type="button" className="board-danger" disabled={busy}
                                aria-label={post.title + ' 삭제'} onClick={() => {
                                  setSelected(post)
                                  deleteDialog.current.showModal()
                                }}>삭제</button>
                            </>
                          )}
                        </div>
                      </div>
                      {expanded === post.id && <Comments hint={commentHint} post={post} api={api} onUpdate={updatePost} />}
                    </li>
                  ))}
                </ul>
                {pageCount > 1 && (
                  <nav className="board-pager" aria-label="게시판 페이지">
                    <button type="button" disabled={currentPage === 1 || busy}
                      onClick={() => setPage(currentPage - 1)}>이전</button>
                    <span>{currentPage} / {pageCount}</span>
                    <button type="button" disabled={currentPage === pageCount || busy}
                      onClick={() => setPage(currentPage + 1)}>다음</button>
                  </nav>
                )}
              </>
            )}
          </div>
        )}

        {(view === 'create' || view === 'edit') && (
          <PostForm post={selected} busy={busy} onSave={savePost}
            onCancel={() => moveTo(view === 'edit' && !editFromList ? 'detail' : 'list')} />
        )}

        {view === 'detail' && selected && (
          <article className="board-card board-detail">
            <h2>{selected.title}</h2>
            <div className="board-meta">
              <strong>{selected.authorName}</strong>
              <time dateTime={selected.createdAt}>{dateText(selected.createdAt)}</time>
              {selected.updatedAt && <span>수정됨</span>}
            </div>
            <p className="board-body">{selected.content}</p>
            <div className="board-actions">
              <button type="button" disabled={busy} onClick={() => moveTo('list')}>목록</button>
              {selected.canManage && (
                <>
                  <button type="button" className="board-danger" disabled={busy}
                    onClick={() => deleteDialog.current.showModal()}>삭제</button>
                  <button type="button" className="board-primary" disabled={busy}
                    onClick={() => { setEditFromList(false); moveTo('edit') }}>수정</button>
                </>
              )}
            </div>
            <Comments hint={commentHint} post={selected} api={api} onUpdate={updatePost} />
          </article>
        )}
      <dialog ref={deleteDialog} className="board-confirm" aria-labelledby="deleteTitle">
          <h2 id="deleteTitle">이 글을 삭제할까요?</h2>
          <strong>{selected?.title}</strong>
          <p>게시글과 댓글이 함께 삭제되며 복구할 수 없어요.</p>
          <div className="board-actions">
            <button type="button" onClick={() => deleteDialog.current.close()}>취소</button>
            <button type="button" className="board-danger" onClick={removePost}>삭제하기</button>
          </div>
        </dialog>
        {isLocalBoard && <p className="board-local">연습용 게시판 · 이 브라우저에만 저장돼요.</p>}
      </div>
    </section>
  )
}

// 다음 게시판의 글을 먼저 읽은 뒤 한 번에 바꿔서 화면이 깜빡이지 않게 해요.
// 응답이 늦거나 실패하면 새 게시판으로 넘어가 불러오는 상태나 오류를 보여줘요.
const waitLimit = 400

const Board = ({ currentUser, organizationCode, section = 'board', sectionTitle = '게시판' }) => {
  const [shown, setShown] = useState(null)
  const ready = shown?.section === section

  useEffect(() => {
    if (ready) return
    let active = true
    const show = (posts) => {
      if (!active) return
      active = false
      setShown({ section, sectionTitle, posts })
    }
    const timer = setTimeout(show, waitLimit)
    createBoardApi(organizationCode, currentUser, section).list().then(show, () => show())
    return () => { active = false; clearTimeout(timer) }
  }, [ready, section, sectionTitle, organizationCode, currentUser])

  if (!shown) return <section className="board-page" aria-busy="true" />
  return (
    <BoardView key={shown.section} section={shown.section} sectionTitle={shown.sectionTitle}
      initialPosts={shown.posts} currentUser={currentUser} organizationCode={organizationCode} />
  )
}

export default Board
