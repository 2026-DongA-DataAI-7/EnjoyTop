import { loadProfile } from './data/profile'
import RoomPicker from './pages/RoomPicker'
import { useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react'
import { useChat } from './api/useChat'
import { serverUrl } from './api/server'
import { request } from './api/request'
import { splitRelation } from './data/relations'
import { readRelations, saveRelations } from './api/relationApi'
import { notify } from './data/feedback'
import { CalendarDays, FileCheck, BookOpen, ClipboardList, MessageCircle, Users, X } from 'lucide-react'
import './App.css'
import './styles/Messenger.css'
import Home from './pages/Home'
import Photo from './pages/Photo'
import Login from './pages/Login'
import Signup from './pages/Signup'
import Chat from './pages/Chat'
import EmployeeList from './pages/EmployeeList'
import { RelationContext } from './context/relations'
import AccountPanel from './pages/AccountPanel'
import RelationStart from './pages/RelationStart'
import ChatAlerts from './pages/ChatAlerts'
import Board from './pages/Board'
import BoardMenu from './pages/BoardMenu'
import Schedule from './pages/Schedule'
import CompanyLogo from './pages/CompanyLogo'
import { companyLogo } from './data/companyLogos'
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

function App() {
  const [initial, setInitial] = useState()
  const [generation, setGeneration] = useState(0)
  const { setRelationsByEmployee } = useContext(RelationContext)
  const endSession = useCallback(() => {
    window.history.replaceState(null, '')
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

function restoreWorkspace(user) {
  const saved = window.history.state?.workfitPage
  if (!user || !saved || saved.companyId !== user.companyId || saved.userId !== user.userId) return {}
  const pages = ['chat', 'employees', 'schedule', 'board', 'celebrations', 'condolences', 'more']
  if (user.isAdmin) pages.push('admin')
  return pages.includes(saved.page) ? saved : {}
}

function Workspace({ initial, endSession }) {
  const [saved] = useState(() => restoreWorkspace(initial))
  const [accountInfo, setLoginUser] = useState(() => initial ? account(initial) : null)
  const chat = useChat(accountInfo?.id, accountInfo?.companyId, endSession)
  const { rooms, messagesByRoom, people } = chat
  const employees = people.filter(p => p.id !== accountInfo?.id)
  const me = people.find(p => p.id === accountInfo?.id)
  const loginUser = accountInfo && {
    ...accountInfo, ...(me?.displayName ? me : {}),
    company: me?.company, defaultTone: me?.defaultTone, profileReady: !!me, department: me?.department ?? '부서 조회 중', position: me?.position ?? '직급 조회 중',
  }
  const { logout } = chat

  const entry = !initial && window.history.state?.workfitAuth
  const [page, setPage] = useState(initial ? saved.page ?? 'chat' : entry?.page ?? 'home')
  const [organizationCode, setOrganizationCode] = useState(initial?.organizationCode ?? entry?.code ?? '')

  useEffect(() => {
    if (accountInfo) return
    const restore = ({ state }) => {
      setOrganizationCode(state?.workfitAuth?.code ?? '')
      setPage(state?.workfitAuth?.page ?? 'home')
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [accountInfo])

  const enterAuth = (next, code) => {
    window.history.pushState({ workfitAuth: { page: next, code } }, '')
    setOrganizationCode(code)
    setPage(next)
  }
  const [pickerVersion, setPickerVersion] = useState(0)
  const [profileSelection, setProfileEmployee] = useState(saved.employeeId ? { id: saved.employeeId } : null)
  const profileEmployee = employees.find(p => p.id === profileSelection?.id)
  const [searchTarget, setSearchTarget] = useState(null)
  const [roomId, setRoomId] = useState(saved.roomId ?? null)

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

  // 방에 있는 누구나 공지를 바꿀 수 있고, 빈 내용을 보내면 공지를 내려요.
  const changeNotice = (text) => chat.request('room:notice', { roomId, text })

  const [toneEnabledByRoom, setToneEnabledByRoom] = useState({})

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
  const [relationTarget, setRelationTarget] = useState(null)
  const [legacyRelations, setLegacyRelations] = useState(false)
  const [employeeTones, setEmployeeTones] = useState(null)
  const userId = accountInfo?.id
  const companyId = accountInfo?.companyId

  // 로그인하면 저장해 둔 관계와 말투를 불러와요.
  useEffect(() => {
    if (!userId) return
    let active = true
    readRelations({ userId, companyId }, () => active)
      .then(data => {
        if (!active) return
        setRelationsByEmployee(data.relations)
        setLegacyRelations(data.legacy)
        setEmployeeTones(data.tones)
        if (data.pending) notify('이전하지 못한 말투는 이 브라우저에 남겨두었어요.')
      })
      .catch(() => { if (active) notify('관계 설정을 불러오지 못했어요. 새로고침해 주세요.') })
    return () => { active = false }
  }, [userId, companyId, setRelationsByEmployee])

  // 관리자가 올린 회사 로고. 채팅 서버에 연결될 때와 로고가 바뀔 때 다시 불러와요.
  const [logoImage, setLogoImage] = useState(null)
  useEffect(() => {
    if (!userId) return
    let version = 0
    const refresh = async () => {
      const current = ++version
      try {
        const { logo } = await request('logo')
        if (version === current) setLogoImage(logo)
      } catch { /* 불러오지 못하면 지금 로고를 그대로 보여줘요. */ }
    }
    refresh()
    window.addEventListener('logo:changed', refresh)
    return () => {
      version++
      window.removeEventListener('logo:changed', refresh)
    }
  }, [userId, companyId])

  const directRooms = rooms.filter(room => room.type === 'direct')

  // 직접 켜고 끄기 전에는 단체방과 관계를 정한 1:1 방만 말투를 켜요.
  const toneEnabled = toneEnabledByRoom[roomId]
    ?? (selectedRoom?.type !== 'direct' || Boolean(relationsByEmployee[selectedRoom.employee.id]))
  const toggleRoomTone = () => setToneEnabledByRoom(prev => ({ ...prev, [roomId]: !toneEnabled }))

  const changeRelations = async (relations, tones) => {
    const saved = await saveRelations({ companyId, userId }, relations, tones, {
      relations: relationsByEmployee, tones: employeeTones,
    })
    const changed = directRooms.filter(({ employee: { id } }) =>
      saved.relations[id] !== relationsByEmployee[id] || saved.tones[id] !== employeeTones[id])
    setToneEnabledByRoom(prev => changed.reduce((next, room) => withoutRoom(next, room.id), prev))
    setRelationsByEmployee(saved.relations)
    setEmployeeTones(saved.tones)
    return saved.relations
  }

  const [calendarDate, setCalendarDate] = useState(saved.calendarDate ?? null)
  // 현재 탭의 방문 기록만 갱신한다. 로그인·로그아웃 시에는 이 기록을 비운다.
  useLayoutEffect(() => {
    if (!accountInfo) return
    const workfitPage = { page, userId: accountInfo.id, companyId: accountInfo.companyId }
    if (page === 'chat') workfitPage.roomId = roomId
    if (page === 'employees') workfitPage.employeeId = profileSelection?.id
    if (page === 'schedule') workfitPage.calendarDate = calendarDate
    window.history.replaceState({ workfitPage }, '')
  }, [accountInfo, page, roomId, profileSelection, calendarDate])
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
    for (const update of [setDraftsByRoom, setFilesByRoom, setToneEnabledByRoom]) {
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

  // 관계를 정하지 않은 직원과 처음 대화할 때만 관계를 물어봐요.
  const startEmployeeChat = employee => {
    const hasRoom = directRooms.some(room => room.employee.id === employee.id && !room.closed)
    if (employeeTones && !legacyRelations && !hasRoom && !relationsByEmployee[employee.id]) setRelationTarget(employee)
    else openEmployeeChat(employee)
  }
  const startWithoutRelation = () => {
    setRelationTarget(null)
    openEmployeeChat(relationTarget)
  }
  const startWithRelation = async value => {
    const { relation, tone } = splitRelation(value)
    const saved = await changeRelations({ [relationTarget.id]: relation }, { [relationTarget.id]: tone })
    if (!saved[relationTarget.id]) throw new Error('관계를 저장하지 못했어요. 상대방의 계정 상태를 확인해 주세요.')
    setRelationTarget(null)
    await openEmployeeChat(relationTarget)
  }

  if (page === 'home') {
    return (
      <Home onEnterOrganization={(code) => enterAuth('login', code)} />
    )
  }

  if (page === 'login') {
    return (
      <Login
        organizationCode={organizationCode}
        onGoHome={() => window.history.back()}
        onGoSignup={() => enterAuth('signup', organizationCode)}
        onLogin={(user) => {
          window.history.replaceState(null, '')
          const next = account(user)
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
        onGoLogin={() => window.history.back()}
      />
    )
  }

  const menus = [
    { id: 'chat', label: '채팅', icon: MessageCircle },
    { id: 'employees', label: '임직원조회', icon: Users },
    { id: 'schedule', label: '일정 관리', icon: CalendarDays },
    { id: 'boardToggle', label: '게시판', icon: ClipboardList },
    { id: 'board', label: '일반게시판', board: true, child: true },
    { id: 'celebrations', label: '경사/희사', board: true, child: true },
    { id: 'condolences', label: '조사/애사', board: true, child: true },
    { id: 'manual', label: '업무매뉴얼', icon: BookOpen, planned: true },
    { id: 'approval', label: '전자결재', icon: FileCheck, planned: true }
  ]
  const unreadTotal = rooms.reduce((sum, room) => sum + (chat.counts[room.id] ?? 0), 0)
  const logo = logoImage
    ? { name: loginUser.company || '회사 로고', image: logoImage }
    : companyLogo(organizationCode)
  const activeMenu = menus.find((menu) => menu.id === page)

  return (
    <main className={activeMenu ? "workfit-shell workspace" : "workfit-shell"} data-page={page}>
      <nav className="workfit-nav" aria-label="워크스페이스 메뉴">
        <strong className={logo && 'has-company-logo'}>{logo ? <CompanyLogo logo={logo} /> : 'work-fit'}</strong>

        {menus.filter((menu) => !menu.child).map((menu) => menu.id === 'boardToggle' ? (
          <BoardMenu
            key={menu.id}
            label={menu.label}
            icon={menu.icon}
            boards={menus.filter((item) => item.child)}
            page={page}
            onSelect={setPage}
          />
        ) : (
          <button
            key={menu.id}
            className={menu.planned ? 'menu-planned' : undefined}
            disabled={menu.planned}
            type="button"
            aria-pressed={page === menu.id}
            onClick={() => menu.id === 'schedule' ? openSchedule(null) : setPage(menu.id)}
          >
            <menu.icon className="menu-icon" size={18} aria-hidden="true" />
            <span>
              {menu.label}
            </span>
            {menu.id === 'chat' && unreadTotal > 0 && (
              <span className="unread-badge" aria-label={`읽지 않은 메시지 ${unreadTotal}개`}>
                {unreadTotal > 99 ? '99+' : unreadTotal}
              </span>
            )}
          </button>
        ))}

        <button
          type="button"
          className="sidebar-account"
          aria-label={`${loginUser.name} 내 프로필 열기`}
          aria-pressed={['more', 'admin'].includes(page)}
          onClick={() => setPage('more')}
        >
          <span className="sidebar-account-name">
            <span className="account-avatar"><Photo src={loginUser.photo}>{(loginUser.displayName || loginUser.name).slice(0, 1)}</Photo></span>
            <strong>{loginUser.displayName || loginUser.name}</strong>
          </span>
          <span className="sidebar-account-info">
            <small>{loginUser.department} · {loginUser.position}</small>
            <small className="account-online">● {chat.status}{loginUser.statusText && ' · ' + loginUser.statusText}</small>
          </span>
        </button>
      </nav>

      {page === 'schedule' ? (
        <Schedule initialDate={calendarDate} onDateChange={setCalendarDate}
          key={loginUser.companyId + '-' + loginUser.id} employees={employees} />
      ) : activeMenu?.board ? (
        <Board
          section={page}
          sectionTitle={activeMenu.label}
          isAdmin={loginUser.isAdmin}
        />
      ) : page === 'more' || page === 'admin' ? (
          <AccountPanel
            onProfileSave={fields => setLoginUser(prev => ({ ...prev, ...fields }))}
          key={page}
          page={page}
          setPage={setPage}
          user={loginUser}
          logo={logo}
          onLogoChange={setLogoImage}
          employees={employees}
          relations={relationsByEmployee}
          chatEmployeeIds={directRooms.map(room => room.employee.id)}
          legacyRelations={legacyRelations}
          tones={employeeTones}
          onSaveRelations={changeRelations}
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
                  onOpen={(id, messageId, fileId) => {
                    setRoomId(id)
                    setSearchTarget({ id, messageId, fileId })
                  }}>
                {({ id, employee, name }) => {
                  const messages = messagesByRoom[id] ?? []
                  const unread = chat.counts[id] ?? 0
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
                        <Photo src={employee?.photo}>{employee ? employee.name.slice(0, 1) : '단체'}</Photo>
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
                  markRead={chat.markRead}
                  searchTarget={searchTarget?.id === roomId ? searchTarget : null}
                  clearSearchTarget={setSearchTarget}
                  onBackToList={() => setRoomId(null)}
                  room={{ ...selectedRoom, memberIds }}
                  currentUser={loginUser}
                  onMemberAction={handleMemberAction}
                  canInvite={canInvite}
                  canSetLimit={canSetLimit}
                  onApplyInvite={applyRoomInvite}
                  notice={selectedRoom.notice ?? ''}
                  canManageNotice={!selectedRoom.closed}
                  onChangeNotice={changeNotice}
                  toneEnabled={toneEnabled}
                  onToggleTone={toggleRoomTone}
                  employee={selectedEmployee}
                  messages={messagesByRoom[roomId] ?? []}
                  onOpenSchedule={openSchedule}
                  onSendMessage={addMessage}
                  onChangeMessage={handleMessageChange}
                  relationsReady={employeeTones !== null && (!legacyRelations || !relationsByEmployee[selectedEmployee?.id])}
                  tone={employeeTones?.[selectedEmployee?.id]}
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
                    <X size={18} aria-hidden="true" />
                  </button>

                  <div className="profile-avatar">
                    <Photo src={profileEmployee.photo}>{profileEmployee.name.slice(0, 1)}</Photo>
                  </div>

                  <h2>{profileEmployee.name}</h2>
                  {profileEmployee.statusText && <p>{profileEmployee.statusText}</p>}
                  <p>{profileEmployee.department} · {profileEmployee.position}</p>

                  {page === 'employees' && (
                    <dl>
                      <dt>이메일</dt>
                      <dd>{profileEmployee.contactEmail || profileEmployee.email || '미등록'}</dd>
                      <dt>연락처</dt>
                      <dd>{profileEmployee.loginId || '미등록'}</dd>
                    </dl>
                  )}

                  <button
                    type="button"
                    onClick={() => startEmployeeChat(profileEmployee)}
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

      <ChatAlerts rooms={rooms} people={people} openRoomId={page === 'chat' ? roomId : null}
        onOpen={id => {
          setRoomId(id)
          setPage('chat')
        }} />

      {relationTarget && (
        <RelationStart name={relationTarget.name} onStart={startWithRelation} onSkip={startWithoutRelation}
          onClose={() => setRelationTarget(null)} />
      )}
    </main>
  )
}

export default App
