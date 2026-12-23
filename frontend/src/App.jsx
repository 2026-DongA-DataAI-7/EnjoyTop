import { loadProfile } from './data/profile'
import { unreadCount } from './data/unread'
import RoomPicker from './pages/RoomPicker'
import { useContext, useState } from 'react'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import viteLogo from './assets/vite.svg'
import './App.css'
import './styles/Messenger.css'
import Home from './pages/Home'
import Login from './pages/Login'
import Signup from './pages/Signup'
import Chat from './pages/Chat'
import EmployeeList from './pages/EmployeeList'
import { RelationContext } from './context/RelationContext'
import AccountPanel from './pages/AccountPanel'
import Board from './pages/Board'
import { registerMeeting } from './data/chatSchedule'
import Schedule from './pages/Schedule'
import './styles/ChatLayout.css'
import './styles/Workspace.css'

import { employees } from './data/organization'
import { changeMessage, messagePreview } from './data/messages'
import { attachmentSummary } from './data/attachments'
import {
  canLeaveRoom, withoutRoom,
  getRoomMembers,
  getRoomRole,
  changeRoomMember
} from './data/roomMembers'


function App() {
  const [loginUser, setLoginUser] = useState(null)

  const [boardsOpen, setBoardsOpen] = useState(false)
  const [page, setPage] = useState('home')
  const [organizationCode, setOrganizationCode] = useState('')
  const [pickerVersion, setPickerVersion] = useState(0)
  const [rooms, setRooms] = useState([])
  const [profileEmployee, setProfileEmployee] = useState(null)
  const [readThrough, setReadThrough] = useState({})
  const [searchTarget, setSearchTarget] = useState(null)
  const [roomId, setRoomId] = useState(null)
  const [messagesByRoom, setMessagesByRoom] = useState({
    preview: [
      { id: 1, sender: 'other', text: '오늘 오후 4시까지 자료 공유 가능할까요?', time: '오전 10:14' }
    ]
  })

  const selectedRoom = rooms.find((room) => room.id === roomId)
  const selectedEmployee = selectedRoom?.employee ?? null
  // 현재 로그인한 사용자의 채팅방 역할
  const myRole = getRoomRole(selectedRoom, loginUser?.id)

  // 최대 인원 설정 권한
  const canSetLimit = Boolean(selectedRoom) && (
    selectedRoom.type !== 'group' || myRole === 'owner'
  )

  // 초대 권한
  const canInvite = canSetLimit || myRole === 'manager'

  // 현재 채팅방 참여자 목록
  const currentMembers = selectedRoom
    ? getRoomMembers(selectedRoom, loginUser?.id)
    : []

  // 전체 참여자 ID
  const memberIds = currentMembers.map(
    (member) => member.userId
  )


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

  // 저장은 상태 업데이트 함수 밖에서 한 번만 실행해요.
  const addMessage = (newMessage, room = selectedRoom) => {
    if (!room || !loginUser) return
    const history = messagesByRoom[room.id] ?? []
    if (history.some((entry) => entry.id === newMessage.id)) return
    const message = { ...newMessage, sentAt: newMessage.sentAt ?? new Date().toISOString() }
    try {
      message.meeting = registerMeeting(loginUser, room, history.at(-1), message)
    } catch {
      message.meeting = { error: true }
    }
    setMessagesByRoom((prev) => ({
      ...prev,
      [room.id]: [...(prev[room.id] ?? []), message]
    }))
  }

  // 현재 방에 참여 중인 사용자가 본인 메시지만 변경할 수 있어요.
  const handleMessageChange = (messageId, action, value) => {
    if (!selectedRoom || !memberIds.includes(loginUser?.id)) return

    const now = new Date().toISOString()
    setMessagesByRoom((prev) => ({
      ...prev,
      [roomId]: (prev[roomId] ?? []).map((item) =>
        item.id === messageId
          ? changeMessage(item, loginUser?.id, action, value, now)
          : item
      ),
    }))
  }

  // 참여자 관리 및 채팅방 나가기
  const handleMemberAction = (targetId, action) => {
    if (action === 'leave') {
      if (targetId !== loginUser?.id || !canLeaveRoom(selectedRoom, targetId)) return
      const storage = 'workfit.roomPrefs.v1.' + loginUser.companyId + '.' + loginUser.id
      const key = selectedRoom.employee ? 'person-' + selectedRoom.employee.id : 'group-' + roomId
      try {
        const prefs = JSON.parse(localStorage.getItem(storage) || '{}')
        localStorage.setItem(storage, JSON.stringify(withoutRoom(prefs, key)))
      } catch {
        // Room removal still works when browser storage is unavailable.
      }
      setPickerVersion(n => n + 1)
      setRooms(prev => prev.filter(room => room.id !== roomId))
      for (const update of [setMessagesByRoom, setDraftsByRoom, setFilesByRoom,
        setReadThrough, setNoticesByRoom, setToneEnabledByRoom]) {
        update(prev => withoutRoom(prev, roomId))
      }
      setSearchTarget(null)
      setRoomId(null)
      return
    }
    if (!myRole) return

    // 참여자 권한 변경 및 방장 위임
    setRooms((prev) => prev.map((room) => {
      if (room.id !== roomId) return room

      const next = changeRoomMember(
        room,
        loginUser?.id,
        targetId,
        action
      )

      // 자동으로 만든 방 이름만 새 방장 이름으로 변경
      if (next.ownerId !== room.ownerId &&
        room.name === `${loginUser.name}님의 단체방`) {

        const owner = employees.find(
          (person) => person.id === next.ownerId
        )

        if (owner) {
          return {
            ...next,
            name: `${owner.name}님의 단체방`
          }
        }
      }

      return next
    }))
  }

  // 채팅방 초대 및 최대 인원 설정
  const applyRoomInvite = (selectedIds, maxMembers) => {

    if (!selectedRoom || !canInvite) return

    if (!canSetLimit && maxMembers !== selectedRoom.maxMembers) {
      return
    }

    // 기존 참여자를 제외하고 새로 초대할 직원 찾기
    const newMembers = employees
      .filter((person) =>
        selectedIds.includes(person.id) &&
        !memberIds.includes(person.id)
      )
      .map((person) => ({
        userId: person.id,
        rmPermission: false,
      }))

    // 기존 참여자와 신규 참여자 합치기
    const members = [...currentMembers, ...newMembers]

    // 최대 인원 검증
    if (
      !Number.isSafeInteger(maxMembers) ||
      maxMembers < Math.max(3, members.length)
    ) return

    // 기존 단체방에 직원 추가
    if (selectedRoom.type === 'group') {
      setRooms((prev) =>
        prev.map((room) =>
          room.id === roomId
            ? { ...room, members, maxMembers }
            : room
        )
      )
      return
    }

    if (newMembers.length === 0) return

    // 새로운 단체 채팅방 생성
    const group = {
      id: crypto.randomUUID(),
      type: 'group',
      name: `${loginUser.name}님의 단체방`,
      ownerId: loginUser?.id,
      members,
      maxMembers,
    }

    setRooms((prev) => [group, ...prev])
    setRoomId(group.id)
  }

  const openEmployeeChat = (employee) => {
    const existingRoom = rooms.find(
      (room) => room.type !== 'group' && room.employee?.id === employee.id
    )

    if (existingRoom) {
      setRooms((prev) => [
        existingRoom,
        ...prev.filter((room) => room.id !== existingRoom.id),
      ])
      setRoomId(existingRoom.id)
    } else {
      const newRoom = {
        id: crypto.randomUUID(),
        employee,
      }

      if (import.meta.env.DEV) {
        const incomingMessage = {
          id: crypto.randomUUID(),
          sender: 'other',
          text: '오늘 회의가 몇 시에 시작하나요?',
          time: new Date().toLocaleTimeString('ko-KR', {
            hour: 'numeric',
            minute: '2-digit',
          }),
        }

        addMessage(incomingMessage, newRoom)
      }

      setRooms((prev) => [newRoom, ...prev])
      setRoomId(newRoom.id)
    }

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
      id: crypto.randomUUID(),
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
          setLoginUser({
            id: user.userId,
            companyId: user.companyId,
            loginId: user.loginId,
            name: user.userName,
            email: user.email,
            departmentId: user.departmentId,
            positionId: user.positionId,
            department: '부서 조회 전',
            position: '직급 조회 전',
            ...loadProfile({ id: user.userId, companyId: user.companyId }),
            isAdmin: user.isAdmin
          })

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
            <small className="account-online">● 온라인{loginUser.statusText && ' · ' + loginUser.statusText}</small>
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
          onLogout={() => {
            setBoardsOpen(false)
            setRelationsByEmployee({})
            setToneLevelsByRoom({})
            setCalendarDate(null)
            setReadThrough({})
            setLoginUser(null)
            setFilesByRoom({})
            setOrganizationCode('')
            setRoomId(null)
            setProfileEmployee(null)
            setPage('home')
          }}
        />
      ) : (
        <>
          <aside className="workfit-list" id="workspace-list">
            {page === 'chat' ? (
              <>
                <h2>채팅</h2>
                {rooms.length === 0 && (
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
                onGoHome={() => setPage('home')}
                onSelectEmployee={setProfileEmployee}
                selectedEmployee={profileEmployee}
                rooms={rooms}
                draftsByRoom={draftsByRoom}
                recentEmployees={rooms
                  .filter((room) => room.employee)
                  .slice(0, 4)
                  .map((room) => room.employee)}
              />
            )}
          </aside>

          <section className="workfit-detail" aria-label="상세 화면">
            {page === 'chat' && (
              selectedRoom ? (
                <Chat
                  key={roomId}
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