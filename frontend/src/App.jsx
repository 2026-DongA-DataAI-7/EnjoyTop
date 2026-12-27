import { localId } from './data/localId'
import { loadProfile } from './data/profile'
import { unreadCount } from './data/unread'
import RoomPicker from './pages/RoomPicker'
import { useCallback, useContext, useEffect, useState } from 'react'
import { useChat } from './api/useChat'
import { serverUrl } from './api/server'
import { notify } from './data/feedback'
import './App.css'
import './styles/Messenger.css'
import Home from './pages/Home'
import Login from './pages/Login'
import Signup from './pages/Signup'
import Chat from './pages/Chat'
import EmployeeList from './pages/EmployeeList'
import { RelationContext } from './context/relations'
import AccountPanel from './pages/AccountPanel'
import Board from './pages/Board'
import { registerMeeting } from './data/chatSchedule'
import Schedule from './pages/Schedule'
import './styles/ChatLayout.css'
import './styles/Workspace.css'

import { messagePreview } from './data/messages'
import { attachmentSummary } from './data/attachments'
import { withoutRoom, getRoomRole } from './data/roomMembers'

function account(user) {
  return {
    id: user.userId, companyId: user.companyId, loginId: user.loginId,
    name: user.userName, email: user.email, isAdmin: user.isAdmin,
    departmentId: user.departmentId, positionId: user.positionId,
    ...loadProfile({ id: user.userId, companyId: user.companyId }),
  }
}

function readKey(user) {
  return 'workfit.read.v1.' + user.companyId + '.' + user.id
}

function readMarkers(user) {
  if (!user) return {}
  try {
    const value = JSON.parse(localStorage.getItem(readKey(user)))
    return value && typeof value === 'object' ? value : {}
  } catch { return {} }
}

function App() {
  const [initial, setInitial] = useState()
  const [generation, setGeneration] = useState(0)
  const { setRelationsByEmployee } = useContext(RelationContext)
  const endSession = useCallback(() => {
    setRelationsByEmployee({})
    setInitial(null)
    setGeneration(value => value + 1)
  }, [setRelationsByEmployee])

  useEffect(() => {
    const controller = new AbortController()
    fetch(serverUrl + '/auth/me', { credentials: 'include', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => setInitial(data?.user ?? null))
      .catch(() => { if (!controller.signal.aborted) setInitial(null) })
    return () => controller.abort()
  }, [])
  if (initial === undefined) return <main className="home-page">로그인 확인 중…</main>
  return <Workspace key={generation} initial={initial} endSession={endSession} />
}

function Workspace({ initial, endSession }) {
  const [accountInfo, setLoginUser] = useState(() => initial ? account(initial) : null)
  const chat = useChat(accountInfo?.id, accountInfo?.companyId, endSession)
  const { rooms, messagesByRoom, people } = chat
  const employees = people.filter(p => p.id !== accountInfo?.id)
  const me = people.find(p => p.id === accountInfo?.id)
  const loginUser = accountInfo && {
    ...accountInfo, department: me?.department ?? '부서 조회 중', position: me?.position ?? '직급 조회 중',
  }
  const { logout } = chat

  const [boardsOpen, setBoardsOpen] = useState(false)
  const [page, setPage] = useState(initial ? 'chat' : 'home')
  const [organizationCode, setOrganizationCode] = useState(initial?.organizationCode ?? '')
  const [pickerVersion, setPickerVersion] = useState(0)
  const [profileEmployee, setProfileEmployee] = useState(null)
  const [readThrough, setReadThrough] = useState(() => readMarkers(accountInfo))
  useEffect(() => {
    if (!accountInfo) return
    try {
      localStorage.setItem(readKey(accountInfo), JSON.stringify(readThrough))
    } catch { /* 저장소 사용이 제한된 경우 현재 탭에서만 읽음 상태를 표시한다. */ }
  }, [accountInfo, readThrough])
  const [searchTarget, setSearchTarget] = useState(null)
  const [roomId, setRoomId] = useState(null)
  const [meetings, setMeetings] = useState({})

  const selectedRoom = rooms.find((room) => room.id === roomId)
  const selectedEmployee = selectedRoom?.employee ?? null
  // 현재 로그인한 사용자의 채팅방 역할
  const myRole = getRoomRole(selectedRoom, loginUser?.id)

  // 최대 인원 설정 권한
  const canSetLimit = Boolean(selectedRoom) && !selectedRoom.closed && (
    selectedRoom.type !== 'group' || myRole === 'owner'
  )

  // 초대 권한
  const canInvite = canSetLimit || myRole === 'manager'

  const memberIds = selectedRoom?.members.map(member => member.userId) ?? []

  const [draftsByRoom, setDraftsByRoom] = useState({})
  const [filesByRoom, setFilesByRoom] = useState({})
  const [noticesByRoom, setNoticesByRoom] = useState({})

  const saveRoomNotice = (text) => {
    const notice = text.trim()
    if (!loginUser.isAdmin || !roomId || !notice) return

    setNoticesByRoom((prev) => ({
      ...prev,
      [roomId]: notice,
    }))
  }

  const [toneEnabledByRoom, setToneEnabledByRoom] = useState({})

  const removeRoomNotice = () => {
    if (!loginUser.isAdmin || !roomId) return

    setNoticesByRoom((prev) => {
      const next = { ...prev }
      delete next[roomId]
      return next
    })
  }

  const toggleRoomTone = () => {
    setToneEnabledByRoom((prev) => ({
      ...prev,
      [roomId]: !(prev[roomId] ?? true),
    }))
  }

  // 작성 중인 첨부파일도 방마다 별도로 보관해요.
  const changeFiles = (items) => {
    setFilesByRoom((prev) => ({ ...prev, [roomId]: items }))
  }

  const changeDraft = (text) => {
    setDraftsByRoom((prev) => ({
      ...prev,
      [roomId]: text
    }))
  }

  const { relationsByEmployee, setRelationsByEmployee } = useContext(RelationContext)
  const [toneLevelsByRoom, setToneLevelsByRoom] = useState({})

  const [calendarDate, setCalendarDate] = useState(null)
  const openSchedule = (date) => {
    setCalendarDate(date)
    setPage('schedule')
  }

  const addMessage = async (text, attachments) => {
    let files
    try {
      files = await Promise.all(attachments.map(async item => ({
        name: item.name, bytes: await item.file.arrayBuffer(),
      })))
    } catch {
      notify('선택한 파일을 읽을 수 없습니다.')
      return false
    }
    const result = await chat.request('chat:message', { roomId, action: 'send', text, files })
    if (!result) return false
    const message = { ...result.message, sender: 'me' }
    let meeting
    try {
      meeting = registerMeeting(loginUser, selectedRoom, messagesByRoom[roomId]?.at(-1), message)
    } catch {
      meeting = { error: true }
    }
    if (meeting) setMeetings(prev => ({ ...prev, [message.id]: meeting }))
    setDraftsByRoom(prev => prev[roomId]?.trim() === text ? withoutRoom(prev, roomId) : prev)
    setFilesByRoom(prev => ({ ...prev, [roomId]: (prev[roomId] ?? []).filter(f => !attachments.includes(f)) }))
    return true
  }

  const handleMessageChange = (messageId, action, text) =>
    chat.request('chat:message', { roomId, messageId, action, text })

  const handleMemberAction = async (targetId, action) => {
    const result = await chat.request('room:member', { roomId, targetId, action })
    if (!result || action !== 'leave') return
    const storage = 'workfit.roomPrefs.v1.' + loginUser.companyId + '.' + loginUser.id
    try {
      const prefs = JSON.parse(localStorage.getItem(storage) || '{}')
      localStorage.setItem(storage, JSON.stringify(withoutRoom(prefs, 'room-' + roomId)))
    } catch { /* 저장소가 차단된 브라우저에서도 나가기는 가능하다. */ }
    setPickerVersion(n => n + 1)
    for (const update of [setDraftsByRoom, setFilesByRoom, setReadThrough, setNoticesByRoom, setToneEnabledByRoom]) {
      update(prev => withoutRoom(prev, roomId))
    }
    setSearchTarget(null)
    setRoomId(current => current === roomId ? null : current)
  }

  const applyRoomInvite = (ids, maxMembers) =>
    chat.request('room:invite', { roomId, ids, maxMembers })

  const openEmployeeChat = async employee => {
    const result = await chat.request('room:open', { targetId: employee.id })
    if (!result) return
    setRoomId(result.roomId)
    setPage('chat')
  }

  const [policy, setPolicy] = useState({
    company: '엔조이탑',
    companyType: '일반기업',
    defaultTone: '해요체',
    approval: '관리자 승인',
  })

  const [requests, setRequests] = useState([])

  const addSignupRequest = (applicant) => {
    const status = policy.approval === '자동 승인' ? '승인' : '대기'
    const request = {
      ...applicant,
      id: localId(),
      createdAt: new Date().toISOString(),
      status,
    }

    setRequests((prev) => [request, ...prev])
    return status
  }

  const reviewRequest = (id, status) => {
    if (!loginUser.isAdmin) return

    setRequests((prev) => prev.map((item) =>
      item.id === id && item.status === '대기'
        ? { ...item, status }
        : item
    ))
  }

  if (page === 'home') {
    return (
      <Home
        onEnterOrganization={(code) => {
          setOrganizationCode(code)
          setPage('login')
        }}
        onGoSignup={(code) => {
          if (typeof code === 'string') setOrganizationCode(code)
          setPage('signup')
        }}
      />
    )
  }

  if (page === 'login') {
    return (
      <Login
        organizationCode={organizationCode}
        onGoHome={() => setPage('home')}
        onGoSignup={() => setPage('signup')}
        onLogin={(user) => {
          const next = account(user)
          setReadThrough(readMarkers(next))
          setLoginUser(next)
          setPage('chat')
        }}
      />
    )
  }

  if (page === 'signup') {
    return (
      <Signup
        organizationCode={organizationCode}
        onGoHome={() => setPage('home')}
        onGoLogin={() => setPage(organizationCode ? 'login' : 'home')}
        onRequestSignup={addSignupRequest}
      />
    )
  }

  const menus = [
    { id: 'chat', label: '채팅' },
    { id: 'employees', label: '임직원조회' },
    { id: 'schedule', label: '일정 관리' },
    { id: 'boardToggle', label: '게시판' },
    { id: 'board', label: '일반게시판', board: true, child: true },
    { id: 'celebrations', label: '경사/희사', board: true, child: true },
    { id: 'condolences', label: '조사/애사', board: true, child: true },
    { id: 'manual', label: '업무매뉴얼', planned: true },
    { id: 'approval', label: '전자결재', planned: true }
  ]
  const unreadByRoom = new Map(rooms.map(({ id }) => [
    id, unreadCount(messagesByRoom[id] ?? [], readThrough[id], loginUser?.id),
  ]))
  const unreadTotal = [...unreadByRoom.values()].reduce((sum, count) => sum + count, 0)
  const activeMenu = menus.find((menu) => menu.id === page)

  return (
    <main className={activeMenu ? "workfit-shell workspace" : "workfit-shell"} data-page={page}>
      <nav className="workfit-nav" aria-label="워크스페이스 메뉴">
        <strong>work-fit</strong>

        {menus.filter((menu) => !menu.child || boardsOpen).map((menu) => menu.id === 'boardToggle' ? (
          <button
            key={menu.id}
            type="button"
            className="board-toggle"
            aria-expanded={boardsOpen}
            data-current={Boolean(activeMenu?.board)}
            onClick={() => setBoardsOpen((open) => !open)}
          >
            {menu.label}
            <span aria-hidden="true" />
          </button>
        ) : (
          <button
            key={menu.id}
            className={menu.child ? 'board-child' : menu.planned ? 'menu-planned' : undefined}
            aria-label={menu.child ? '게시판 하위 메뉴 ' + menu.label : undefined}
            disabled={menu.planned}
            type="button"
            aria-pressed={page === menu.id}
            onClick={() => menu.id === 'schedule' ? openSchedule(null) : setPage(menu.id)}
          >
            {menu.label}
            {menu.id === 'chat' && unreadTotal > 0 && (
              <span className="unread-badge" aria-label={`읽지 않은 메시지 ${unreadTotal}개`}>
                {unreadTotal > 99 ? '99+' : unreadTotal}
              </span>
            )}
            {menu.planned && <small>(추후 업데이트)</small>}
          </button>
        ))}

        <button
          type="button"
          className="sidebar-account"
          aria-label={`${loginUser.name} 내 프로필 열기`}
          aria-pressed={['more', 'admin'].includes(page)}
          onClick={() => setPage('more')}
        >
          <span className="account-avatar">{loginUser.photo ? <img src={loginUser.photo} alt="" /> : (loginUser.displayName || loginUser.name).slice(0, 1)}</span>
          <span>
            <strong>{loginUser.displayName || loginUser.name}</strong>
            <small>{loginUser.department} · {loginUser.position}</small>
            <small className="account-online">● {chat.status}{loginUser.statusText && ' · ' + loginUser.statusText}</small>
          </span>
        </button>
      </nav>

      {page === 'schedule' ? (
        <Schedule initialDate={calendarDate} key={loginUser.companyId + '-' + loginUser.id} user={loginUser} />
      ) : activeMenu?.board ? (
        <Board
          key={page}
          section={page}
          sectionTitle={activeMenu.label}
          currentUser={loginUser}
          organizationCode={organizationCode}
        />
      ) : page === 'more' || page === 'admin' ? (
          <AccountPanel
            onProfileSave={fields => setLoginUser(prev => ({ ...prev, ...fields }))}
          key={page}
          page={page}
          setPage={setPage}
          user={loginUser}
          employees={employees}
          relations={relationsByEmployee}
          tones={toneLevelsByRoom}
          onSaveRelations={(relations, tones) => {
            setRelationsByEmployee(relations)
            setToneLevelsByRoom(tones)
          }}
          policy={policy}
          onSavePolicy={setPolicy}
          requests={requests}
          onReview={reviewRequest}
          onLogout={logout}
        />
      ) : (
        <>
          <aside className="workfit-list" id="workspace-list" aria-label={page === 'chat' ? '채팅 목록' : '임직원 목록'}>
            {page === 'chat' ? (
              <>
                {chat.status !== '온라인' && <p className="picker-info" role="status">채팅 서버 {chat.status}…</p>}
                {chat.status === '온라인' && rooms.length === 0 && (
                  <button type="button" onClick={() => setPage('employees')}>
                    임직원조회에서 첫 대화 시작하기
                  </button>
                )}

                <RoomPicker key={JSON.stringify([loginUser.companyId,loginUser.id,pickerVersion])} user={loginUser} rooms={rooms} history={messagesByRoom}
                  onOpen={(id, messageId) => {
                    setRoomId(id)
                    setSearchTarget({ id, messageId })
                  }}>
                {({ id, employee, name }) => {
                  const messages = messagesByRoom[id] ?? []
                  const unread = unreadByRoom.get(id)
                  const lastMessage = messages[messages.length - 1]
                  const draft = draftsByRoom[id]?.trim() || attachmentSummary(filesByRoom[id])

                  return (
                    <button
                      className="room-row"
                      key={id}
                      type="button"
                      aria-pressed={roomId === id}
                      onClick={() => setRoomId(id)}
                    >
                      <span className={employee ? "room-avatar" : "room-avatar is-group"} aria-hidden="true">
                        {employee ? employee.name.slice(0, 1) : '단체'}
                      </span>
                      <strong>{name ?? employee?.name}</strong>
                      {lastMessage?.time && <time>{lastMessage.time}</time>}
                      <small>
                        {draft ? `작성 중 · ${draft}` : messagePreview(lastMessage) || '새 대화'}
                      </small>
                      {unread > 0 && (
                        <span className="unread-badge" aria-label={`읽지 않은 메시지 ${unread}개`}>
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </button>
                  )
                }}
                </RoomPicker>
              </>
            ) : (
              <EmployeeList
                employees={employees}
                onGoHome={logout}
                onSelectEmployee={setProfileEmployee}
                selectedEmployee={profileEmployee}
                rooms={rooms}
                draftsByRoom={draftsByRoom}
                recentEmployees={rooms
                  .filter((room) => room.employee && !room.closed)
                  .slice(0, 4)
                  .map((room) => room.employee)}
              />
            )}
          </aside>

          <section className="workfit-detail" aria-label="상세 화면">
            {page === 'chat' && (
              selectedRoom ? (
                <Chat
                  key={selectedRoom.membershipId}
                  employees={employees}
                  hasOlder={chat.more.includes(roomId)}
                  loadOlder={() => chat.loadOlder(selectedRoom)}
                  meetings={meetings}
                  setReadThrough={setReadThrough}
                  searchTarget={searchTarget?.id === roomId ? searchTarget : null}
                  clearSearchTarget={setSearchTarget}
                  onBackToList={() => setRoomId(null)}
                  room={{ ...selectedRoom, memberIds }}
                  currentUser={loginUser}
                  onMemberAction={handleMemberAction}
                  canInvite={canInvite}
                  canSetLimit={canSetLimit}
                  onApplyInvite={applyRoomInvite}
                  notice={noticesByRoom[roomId] ?? ''}
                  canManageNotice={loginUser.isAdmin}
                  onSaveNotice={saveRoomNotice}
                  onRemoveNotice={removeRoomNotice}
                  toneEnabled={toneEnabledByRoom[roomId] ?? true}
                  onToggleTone={toggleRoomTone}
                  employee={selectedEmployee}
                  messages={messagesByRoom[roomId] ?? []}
                  onOpenSchedule={openSchedule}
                  onSendMessage={addMessage}
                  onChangeMessage={handleMessageChange}
                  toneLevel={toneLevelsByRoom[selectedEmployee?.id] ?? '균형'}
                  inputText={draftsByRoom[roomId] ?? ''}
                  onDraftChange={changeDraft}
                  pendingFiles={filesByRoom[roomId] ?? []}
                  onFilesChange={changeFiles}
                />
              ) : (
                <p className="workfit-empty">대화방을 선택해 주세요.</p>
              )
            )}

            {page !== 'chat' && (
              profileEmployee ? (
                <article className="employee-profile">
                  <button
                    type="button"
                    className="profile-close"
                    aria-label="직원 프로필 닫기"
                    onClick={() => setProfileEmployee(null)}
                  >
                    ×
                  </button>

                  <div className="profile-avatar">
                    {profileEmployee.name.slice(0, 1)}
                  </div>

                  <h2>{profileEmployee.name}</h2>
                  <p>{profileEmployee.department} · {profileEmployee.position}</p>

                  {page === 'employees' && (
                    <dl>
                      <dt>이메일</dt>
                      <dd>{profileEmployee.email || '미등록'}</dd>
                      <dt>연락처</dt>
                      <dd>{profileEmployee.loginId || '미등록'}</dd>
                    </dl>
                  )}

                  <button
                    type="button"
                    onClick={() => openEmployeeChat(profileEmployee)}
                  >
                    1:1 대화 시작
                  </button>
                </article>
              ) : (
                <p className="workfit-empty">목록에서 직원을 선택해 주세요.</p>
              )
            )}
          </section>
        </>
      )}
    </main>
  )
}

export default App