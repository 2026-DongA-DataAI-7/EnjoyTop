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
import './styles/ChatLayout.css'

import { employees } from './data/organization'
import { changeMessage, messagePreview } from './data/messages'
import { attachmentSummary } from './data/attachments'
import {
  getRoomMembers,
  getRoomRole,
  changeRoomMember
} from './data/roomMembers'

const demoUser = {
  id: 3,
  name: '홍수환',
  department: '기획팀',
  position: '팀장',
  email: 'admin@example.com',
  isAdmin: true,
}

function App() {
  const [page, setPage] = useState('home')
  const [organizationCode, setOrganizationCode] = useState('')
  const [rooms, setRooms] = useState([])
  const [profileEmployee, setProfileEmployee] = useState(null)
  const [roomId, setRoomId] = useState(null)
  const [messagesByRoom, setMessagesByRoom] = useState({
    preview: [
      { id: 1, sender: 'other', text: '오늘 오후 4시까지 자료 공유 가능할까요?', time: '오전 10:14' }
    ]
  })

  const selectedRoom = rooms.find((room) => room.id === roomId)
  const selectedEmployee = selectedRoom?.employee ?? null
  // 현재 로그인한 사용자의 채팅방 역할
  const myRole = getRoomRole(selectedRoom, demoUser.id)

  // 최대 인원 설정 권한
  const canSetLimit = Boolean(selectedRoom) && (
    selectedRoom.type !== 'group' || myRole === 'owner'
  )

  // 초대 권한
  const canInvite = canSetLimit || myRole === 'manager'

  // 현재 채팅방 참여자 목록
  const currentMembers = selectedRoom
    ? getRoomMembers(selectedRoom, demoUser.id)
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
    if (!demoUser.isAdmin || !roomId || !notice) return

    setNoticesByRoom((prev) => ({
      ...prev,
      [roomId]: notice,
    }))
  }

  const [toneEnabledByRoom, setToneEnabledByRoom] = useState({})

  const removeRoomNotice = () => {
    if (!demoUser.isAdmin || !roomId) return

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

  const { relationsByEmployee, changeRelation } = useContext(RelationContext)
  const [toneLevelsByRoom, setToneLevelsByRoom] = useState({})

  const changeToneLevel = (level) => {
    setToneLevelsByRoom((prev) => ({
      ...prev,
      [selectedEmployee.Id]: level
    }))
  }

  const addMessage = (newMessage) => {
    setMessagesByRoom((prev) => ({
      ...prev,
      [roomId]: [...(prev[roomId] ?? []), newMessage]
    }))
  }

  // 현재 방에 참여 중인 사용자가 본인 메시지만 변경할 수 있어요.
  const handleMessageChange = (messageId, action, value) => {
    if (!selectedRoom || !memberIds.includes(demoUser.id)) return

    const now = new Date().toISOString()
    setMessagesByRoom((prev) => ({
      ...prev,
      [roomId]: (prev[roomId] ?? []).map((item) =>
        item.id === messageId
          ? changeMessage(item, demoUser.id, action, value, now)
          : item
      ),
    }))
  }

  // 참여자 관리 및 채팅방 나가기
  const handleMemberAction = (targetId, action) => {
    if (!myRole) return

    // 채팅방 나가기
    if (action === 'leave') {
      if (targetId !== demoUser.id) return

      // 방장은 다른 참여자가 있으면 먼저 방장을 넘겨야 함
      if (myRole === 'owner' && currentMembers.length > 1) return

      setRooms((prev) =>
        prev.filter((room) => room.id !== roomId)
      )

      // 나간 방의 로컬 파일 참조를 정리해요.
      changeFiles([])
      setMessagesByRoom((prev) => {
        const next = { ...prev }
        delete next[roomId]
        return next
      })
      setRoomId(null)
      return
    }

    // 참여자 권한 변경 및 방장 위임
    setRooms((prev) => prev.map((room) => {
      if (room.id !== roomId) return room

      const next = changeRoomMember(
        room,
        demoUser.id,
        targetId,
        action
      )

      // 자동으로 만든 방 이름만 새 방장 이름으로 변경
      if (next.ownerId !== room.ownerId &&
        room.name === `${demoUser.name}님의 단체방`) {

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
      name: `${demoUser.name}님의 단체방`,
      ownerId: demoUser.id,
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

        setMessagesByRoom((prev) => ({
          ...prev,
          [newRoom.id]: [incomingMessage],
        }))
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
    if (!demoUser.isAdmin) return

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
        onLogin={() => setPage('chat')}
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
    { id: 'board', label: '게시판' },
    { id: 'employees', label: '조직도' },
    { id: 'settings', label: '관계 설정' },
  ]

  return (
    <main className="workfit-shell" data-page={page}>
      <nav className="workfit-nav" aria-label="워크스페이스 메뉴">
        <strong>work-fit</strong>

        {menus.map((menu) => (
          <button
            key={menu.id}
            type="button"
            aria-pressed={page === menu.id}
            onClick={() => setPage(menu.id)}
          >
            {menu.label}
          </button>
        ))}

        <button
          type="button"
          className="sidebar-account"
          aria-label={`${demoUser.name} 내 프로필 열기`}
          aria-pressed={page === 'more' || page === 'admin'}
          onClick={() => setPage('more')}
        >
          <span className="account-avatar">{demoUser.name.slice(0, 1)}</span>
          <span>
            <strong>{demoUser.name}</strong>
            <small>{demoUser.department} · {demoUser.position}</small>
            <small className="account-online">● 온라인</small>
          </span>
        </button>
      </nav>

      {page === 'board' ? (
        <Board
          currentUser={demoUser}
          organizationCode={organizationCode}
        />
      ) : page === 'more' || page === 'admin' ? (
        <AccountPanel
          key={page}
          page={page}
          setPage={setPage}
          user={demoUser}
          policy={policy}
          onSavePolicy={setPolicy}
          requests={requests}
          onReview={reviewRequest}
          onLogout={() => {
            setFilesByRoom({})
            setOrganizationCode('')
            setRoomId(null)
            setProfileEmployee(null)
            setPage('home')
          }}
        />
      ) : (
        <>
          <aside className="workfit-list">
            {page === 'chat' ? (
              <>
                <h2>채팅</h2>

                {rooms.length === 0 && (
                  <button type="button" onClick={() => setPage('employees')}>
                    조직도에서 첫 대화 시작하기
                  </button>
                )}

                {rooms.map(({ id, employee, name }) => {
                  const messages = messagesByRoom[id] ?? []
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
                    </button>
                  )
                })}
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
                  onBackToList={() => setRoomId(null)}
                  room={{ ...selectedRoom, memberIds }}
                  currentUser={demoUser}
                  onMemberAction={handleMemberAction}
                  canInvite={canInvite}
                  canSetLimit={canSetLimit}
                  onApplyInvite={applyRoomInvite}
                  notice={noticesByRoom[roomId] ?? ''}
                  canManageNotice={demoUser.isAdmin}
                  onSaveNotice={saveRoomNotice}
                  onRemoveNotice={removeRoomNotice}
                  toneEnabled={toneEnabledByRoom[roomId] ?? true}
                  onToggleTone={toggleRoomTone}
                  employee={selectedEmployee}
                  messages={messagesByRoom[roomId] ?? []}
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

                  <label htmlFor="profileRelation">이 사람과 나의 관계</label>
                  <select
                    id="profileRelation"
                    value={relationsByEmployee[profileEmployee.id] ?? ''}
                    onChange={(e) =>
                      changeRelation(profileEmployee.id, e.target.value)
                    }
                  >
                    <option value="" disabled>관계를 선택하세요</option>
                    {['상사', '동료', '후배'].map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>

                  <label htmlFor="profileTone">말투 강도</label>
                  <select
                    id="profileTone"
                    value={toneLevelsByRoom[profileEmployee.id] ?? '균형'}
                    onChange={(e) => setToneLevelsByRoom({
                      ...toneLevelsByRoom,
                      [profileEmployee.id]: e.target.value,
                    })}
                  >
                    {['격식 강조', '균형', '부드럽게'].map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>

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