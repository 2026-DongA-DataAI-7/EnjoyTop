import { resolveTone } from '../api/relationApi'
import { useSchedules } from '../api/scheduleApi'
import { unreadPeople } from '../data/unread'
import AiSuggestions from './AiSuggestions'
import ScheduleDialog from './ScheduleDialog'
import { readPreferences } from '../data/preferences'
import { notify, confirmAction } from '../data/feedback'
import { Fragment, useEffect, useRef, useContext, useState } from 'react'
import { RelationContext } from '../context/relations'
import '../styles/Chat.css'
import { backgroundStyle } from '../data/chatBackground'
import RoomInvite from './RoomInvite'
import RoomMembers, { LeaveRoom } from './RoomMember'
import RoomMenu from './RoomMenu'
import { canLeaveRoom } from '../data/roomMembers'
import NearbyRestaurants from './NearbyRestaurants'
import ChatMessage from './ChatMessage'
import { AttachButton, ChatAttachments } from './ChatAttachments'
import { prepareAttachments } from '../data/attachments'
import { MESSAGE_LIMIT, messageText } from '../data/messages'
import { useScheduleAI } from '../api/useScheduleAI'
import { addMeeting, findMeetings, loadSkips, meetingDraft, skipKey, skipMeeting } from '../data/chatSchedule'

// 동시에 다른 참여자가 초대하면 이전 선택과 정원을 초기화한다.
const memberKey = room => [room.maxMembers, ...room.memberIds].join('-')

const Chat = ({
    employee,
    employees,
    hasOlder,
    loadOlder,
    room,
    currentUser,
    onMemberAction,
    onBackToList,
    canInvite,
    canSetLimit,
    onApplyInvite,
    messages,
    markRead,
    searchTarget,
    clearSearchTarget,
    onSendMessage,
    onOpenSchedule,
    onChangeMessage,
    notice,
    canManageNotice,
    onChangeNotice,
    toneLevel: storedTone,
    inputText,
    toneEnabled,
    onToggleTone,
    pendingFiles,
    onFilesChange,
    onDraftChange: setInputText
}) => {
    const [applied, setApplied] = useState(null)
    const [sending, setSending] = useState(false)
    const [editingNotice, setEditingNotice] = useState(false)
    const [noticeDraft, setNoticeDraft] = useState('')
    const [inviteOpen, setInviteOpen] = useState(false)
    const [fileError, setFileError] = useState('')
    const [listOpen, setListOpen] = useState(false)
    const listToggleRef = useRef(null)

    // 채팅 목록 창: 방을 고르거나 바깥을 누르거나 Esc를 누르면 닫아요.
    useEffect(() => {
        if (!listOpen) return
        const list = document.getElementById('workspace-list')
        const closeOutside = (event) => {
            if (!list?.contains(event.target) && !listToggleRef.current?.contains(event.target)) setListOpen(false)
        }
        const closeOnPick = (event) => {
            if (event.target.closest('.room-row, .chat-results button:has(strong)')) setListOpen(false)
        }
        const closeOnEscape = (event) => {
            // 검색어가 있으면 Esc는 검색어를 먼저 지워요.
            if (event.key !== 'Escape' || event.target.value && list?.contains(event.target)) return
            setListOpen(false)
            listToggleRef.current?.focus({ preventScroll: true })
        }
        document.addEventListener('pointerdown', closeOutside)
        document.addEventListener('focusin', closeOutside)
        document.addEventListener('keydown', closeOnEscape, true)
        list?.addEventListener('click', closeOnPick)
        return () => {
            document.removeEventListener('pointerdown', closeOutside)
            document.removeEventListener('focusin', closeOutside)
            document.removeEventListener('keydown', closeOnEscape, true)
            list?.removeEventListener('click', closeOnPick)
        }
    }, [listOpen])

    const [preferences] = useState(() => readPreferences(currentUser))
    const isGroup = room.type === 'group'
    const { items: entries, setItems: setEntries } = useSchedules()
    const [skips, setSkips] = useState(() => loadSkips(currentUser))
    const scheduleAnswers = useScheduleAI(room, preferences.schedule ? messages : [])
    const meetings = findMeetings(room, messages, entries, undefined, scheduleAnswers)
    const [newMeeting, setNewMeeting] = useState(null)
    const openRoomMeeting = () => {
        setInviteOpen(false)
        setEditingNotice(false)
        const members = new Set(room.memberIds)
        members.delete(currentUser.id)
        const guests = employees.filter(person => members.has(person.id))
        const groupRoomId = isGroup && guests.length === members.size ? room.id : null
        setNewMeeting({ draft: meetingDraft(room, {}), guests, groupRoomId })
    }
    const saveMeeting = async (meeting) => {
        setEntries(await addMeeting(entries, meeting))
        notify(meeting.groupRoomId ? '내 일정에 추가하고 단체방에 초대를 보냈어요.' : meeting.targetIds.length
            ? `내 일정에 추가하고 ${meeting.targetIds.length}명에게 초대를 보냈어요.`
            : '내 일정에 추가했어요.')
    }
    const openNotice = () => {
        setInviteOpen(false)
        setNoticeDraft(notice)
        setEditingNotice(true)
    }
    const noticeButton = canManageNotice && (
        <button type="button" onClick={openNotice}>{notice ? '공지 수정' : '공지 쓰기'}</button>
    )
    const { relationsByEmployee } = useContext(RelationContext)
    const selectedRelation = !isGroup && employee ? relationsByEmployee[employee.id] : null
    const toneLevel = resolveTone(selectedRelation, isGroup ? null : storedTone, currentUser.defaultTone)
    const relation = selectedRelation === '상사' ? '직속 상사' : selectedRelation

    const lastMessage = messages[messages.length - 1]
    let suggestedReply = ''

    if (lastMessage?.sender === 'other' && lastMessage.status !== 2) {
        const text = messageText(lastMessage)
        const formal = toneEnabled && toneLevel === '높임말'
        const casual = toneEnabled && toneLevel === '반말'

        if (text.includes('회의') && (text.includes('몇 시') || text.includes('시간'))) {
            suggestedReply = formal
                ? '회의 시작 시간을 확인한 뒤 알려드리겠습니다.'
                : casual ? '회의 시작 시간을 확인하고 알려줄게.' : '회의 시작 시간을 확인해서 알려드릴게요.'
        } else if (text.includes('자료')) {
            suggestedReply = formal
                ? '말씀하신 자료를 확인한 뒤 회신드리겠습니다.'
                : casual ? '자료 확인하고 답할게.' : '말씀하신 자료를 확인하고 답드릴게요.'
        }
    }

    const hasTone = toneEnabled && relation != null
    const reply = preferences.replies ? suggestedReply : ''
    const panelText = !inputText.trim() && !room.closed ? reply : ''
    const aiEnabled = preferences.replies && toneEnabled && !room.closed && !sending
    const contextKey = JSON.stringify([currentUser.defaultTone, messages.slice(-5).map(m => [m.id, m.status, m.editedAt, m.text])])
    const aiRelation = isGroup ? '동료' : (selectedRelation === '직속 상사' ? '상사' : selectedRelation || '동료')
    const alreadyApplied = applied && applied.text === inputText && applied.level === toneLevel && applied.relation === aiRelation
    const chatListRef = useRef(null)
    const inputRef = useRef(null)
    const followLatestRef = useRef(true)

    const pickFiles = (files) => {
        if (room.closed) return
        const { items, error } = prepareAttachments(files)
        if (items.length + pendingFiles.length > 10 ||
            [...pendingFiles, ...items].reduce((sum, file) => sum + file.size, 0) > 5 * 1024 * 1024) {
            setFileError('한 번에 10개, 총 5MB까지 첨부할 수 있어요.')
            return
        }
        setFileError(error)
        if (items.length) {
            onFilesChange([...pendingFiles, ...items])
            inputRef.current?.focus({ preventScroll: true })
        }
    }

    const removeFile = (id) => {
        onFilesChange(pendingFiles.filter((item) => item.id !== id))
        setFileError('')
    }

    const handlePaste = (event) => {
        if (!event.clipboardData.files.length) return
        event.preventDefault()
        pickFiles(event.clipboardData.files)
    }

    const scrollbarTimer = useRef(null)
    useEffect(() => () => clearTimeout(scrollbarTimer.current), [])

    const handleChatScroll = (e) => {
        const list = e.currentTarget
        list.dataset.scrolling = 'true'
        clearTimeout(scrollbarTimer.current)
        scrollbarTimer.current = setTimeout(() => {
            delete list.dataset.scrolling
        }, 800)
        const distanceFromBottom =
            list.scrollHeight - list.scrollTop - list.clientHeight

        followLatestRef.current = distanceFromBottom <= 24
    }

    useEffect(() => {
        const list = chatListRef.current

        if (list && followLatestRef.current) {
            list.scrollTop = list.scrollHeight
        }
    }, [messages, pendingFiles.length, fileError, panelText])

    const clearHighlight = useRef(null)
    useEffect(() => () => clearHighlight.current?.(), [])

    useEffect(() => {
        if (!searchTarget) return
        clearHighlight.current?.()
        const list = chatListRef.current
        const row = Array.from(list.querySelectorAll('[data-message-id]'))
            .find(node => node.dataset.messageId === String(searchTarget.messageId))
        const target = searchTarget.fileId == null
            ? row?.querySelector('.chat-bubble')
            : row?.querySelector(`[data-file-id="${searchTarget.fileId}"]`)
        followLatestRef.current = !target
        const frame = requestAnimationFrame(() => {
            setInviteOpen(false)
            clearSearchTarget(null)
            if (target) {
                target.scrollIntoView({ block: 'center', inline: 'nearest' })
                target.classList.add('search-hit')
                const timer = setTimeout(() => clearHighlight.current?.(), 2600)
                clearHighlight.current = () => {
                    clearTimeout(timer)
                    target.classList.remove('search-hit')
                    clearHighlight.current = null
                }
            } else {
                list.scrollTop = list.scrollHeight
            }
        })
        return () => cancelAnimationFrame(frame)
    }, [searchTarget, clearSearchTarget])

    const readId = room.members.find(m => m.userId === currentUser.id)?.readId ?? 0
    useEffect(() => {
        const list = chatListRef.current
        const lastId = messages.at(-1)?.id
        if (!list || lastId == null || lastId <= readId || inviteOpen || searchTarget) return
        let requested = false

        const markVisible = () => {
            if (document.visibilityState !== 'visible' || !list.clientHeight) return
            if (list.scrollHeight - list.scrollTop - list.clientHeight > 24) return
            if (requested) return
            requested = true
            markRead(room.id, room.membershipId, lastId)
        }

        const frame = requestAnimationFrame(markVisible)
        list.addEventListener('scroll', markVisible)
        document.addEventListener('visibilitychange', markVisible)
        window.addEventListener('resize', markVisible)
        return () => {
            cancelAnimationFrame(frame)
            list.removeEventListener('scroll', markVisible)
            document.removeEventListener('visibilitychange', markVisible)
            window.removeEventListener('resize', markVisible)
        }
    }, [room.id, room.membershipId, readId, messages, inviteOpen, searchTarget, markRead])

    const text = inputText.trim()
    const canSend = !sending && !room.closed && (text !== '' || pendingFiles.length > 0) && text.length <= MESSAGE_LIMIT

    const handleSend = async (event) => {
        event.preventDefault()
        if (!canSend) return
        setSending(true)
        followLatestRef.current = true
        try {
            if (await onSendMessage(text, pendingFiles)) {
                setFileError('')
                inputRef.current?.focus()
            }
        } finally {
            setSending(false)
        }
    }

    const day = item => new Date(item.sentAt).toLocaleDateString('ko-KR')
    // 같은 사람이 같은 시각에 이어서 보낸 메시지는 마지막에만 시간을 표시해요.
    const continues = (item, next) => Boolean(next) && next.userId === item.userId &&
        next.time === item.time && day(next) === day(item)
    const fetchEarlier = async () => {
        const list = chatListRef.current
        const height = list.scrollHeight
        followLatestRef.current = false
        await loadOlder()
        requestAnimationFrame(() => { list.scrollTop += list.scrollHeight - height })
    }

    return (
        <div
            className={`chat-window ${listOpen ? '' : 'chat-focused'}`}
            onDragOver={(e) => {
                if (e.dataTransfer.types.includes('Files')) e.preventDefault()
            }}
            onDrop={(e) => {
                if (!e.dataTransfer.types.includes('Files')) return
                e.preventDefault()
                if (!inviteOpen) pickFiles(e.dataTransfer.files)
            }}
        >
            <header className="chat-header">
                <div className="chat-header-side">
                    <button type="button" className="chat-back lux-btn lux-btn-soft" onClick={onBackToList}>
                        ‹ 목록
                    </button>
                    <button
                        ref={listToggleRef}
                        type="button"
                        className="lux-btn lux-btn-soft chat-list-toggle"
                        aria-controls="workspace-list"
                        aria-expanded={listOpen}
                        onClick={() => setListOpen((prev) => !prev)}
                    >
                        {listOpen ? '목록 닫기' : '목록 열기'}
                    </button>
                </div>
                <h1 className={isGroup ? undefined : 'chat-title-person'}>
                    {isGroup ? room.name : employee.name}
                    <span>
                        {isGroup
                            ? ` · ${room.members.length}/${room.maxMembers}명`
                            : [employee.position, employee.department].filter(Boolean).join(' · ')}
                    </span>
                </h1>
                <div className="chat-header-side">
                    <button
                        type="button"
                        className={`lux-btn ${toneEnabled ? 'lux-btn-cobalt' : 'lux-btn-soft'}`}
                        aria-label="관계 말투"
                        aria-pressed={toneEnabled}
                        onClick={onToggleTone}
                    >
                        관계 말투 {toneEnabled ? 'ON' : 'OFF'}
                    </button>
                    <RoomMenu>
                        {isGroup && (
                            <RoomMembers
                                room={room}
                                currentUser={currentUser}
                                onOpen={() => setInviteOpen(false)}
                                onMemberAction={onMemberAction}
                            />
                        )}
                        {/* 공지는 항상 두 번째에 둬요. 1:1 방은 참여자 메뉴가 없어 초대 다음에 와요. */}
                        {isGroup && noticeButton}
                        {canInvite && (
                            <button type="button" onClick={() => setInviteOpen(true)}>
                                {canSetLimit ? '초대 · 인원 설정' : '초대'}
                            </button>
                        )}
                        {!isGroup && noticeButton}
                        {!room.closed && (
                            <button type="button" onClick={openRoomMeeting}>일정 추가</button>
                        )}
                        {(!isGroup || canLeaveRoom(room, currentUser.id)) && (
                            <LeaveRoom room={room} onLeave={() => onMemberAction(currentUser.id, 'leave')} />
                        )}
                    </RoomMenu>
                </div>
            </header>

            {newMeeting && (
                <ScheduleDialog employees={employees} initial={newMeeting.draft} initialGuests={newMeeting.guests}
                    groupRoomId={newMeeting.groupRoomId}
                    onSave={saveMeeting} onClose={() => setNewMeeting(null)} />
            )}

            {canInvite && inviteOpen && (
                <RoomInvite
                    key={memberKey(room)}
                    employees={employees}
                    room={room}
                    canSetLimit={canSetLimit}
                    onClose={() => setInviteOpen(false)}
                    onApply={async (ids, max) => {
                        if (await onApplyInvite(ids, max)) setInviteOpen(false)
                    }}
                />
            )}

            {/* 상단 바는 그대로 두고 이 영역만 채팅 목록과 너비를 나눠요. */}
            <div className="chat-body">
                {(notice || (canManageNotice && editingNotice)) && (
                    <section className="room-notice" aria-label="채팅방 공지">
                        {canManageNotice && editingNotice ? (
                            <form
                                onSubmit={async (e) => {
                                    e.preventDefault()
                                    if (!noticeDraft.trim() || !await onChangeNotice(noticeDraft)) return
                                    notify('공지를 저장했어요.')
                                    setEditingNotice(false)
                                }}
                            >
                                <label htmlFor="roomNotice">공지사항</label>
                                <input
                                    id="roomNotice"
                                    autoFocus
                                    value={noticeDraft}
                                    maxLength={500}
                                    placeholder="채팅방에 알릴 내용을 입력하세요"
                                    onChange={(e) => setNoticeDraft(e.target.value)}
                                />
                                <button type="submit" className="lux-btn lux-btn-alabaster" disabled={!noticeDraft.trim()}>
                                    저장
                                </button>
                                <button type="button" className="lux-btn lux-btn-soft" onClick={() => setEditingNotice(false)}>
                                    취소
                                </button>
                                {notice && (
                                    <button
                                        type="button"
                                        className="lux-btn lux-btn-soft"
                                        onClick={async () => {
                                            if (!await confirmAction('이 채팅방의 공지를 내릴까요?', '공지 내리기')) return
                                            if (!await onChangeNotice('')) return
                                            notify('공지를 내렸어요.')
                                            setNoticeDraft('')
                                            setEditingNotice(false)
                                        }}
                                    >
                                        공지 내리기
                                    </button>
                                )}
                            </form>
                        ) : (
                            <div className="room-notice-bar">
                                <strong>공지</strong>
                                <span>{notice}</span>

                                {canManageNotice && (
                                    <button
                                        type="button"
                                        className="lux-btn lux-btn-soft"
                                        onClick={openNotice}
                                    >
                                        수정
                                    </button>
                                )}
                            </div>
                        )}
                    </section>
                )}

                <div className="chat-scene" style={backgroundStyle(preferences)}>
                    <ul
                        className="chat-list"
                        data-size={preferences.size}
                        aria-label="대화 목록"
                        ref={chatListRef}
                        onScroll={handleChatScroll}
                    >
                        {hasOlder && <li className="chat-date">
                            <button type="button" onClick={fetchEarlier}>이전 메시지 불러오기</button>
                        </li>}
                        {messages.length === 0 && (
                            <li className="chat-empty">
                                {room.closed ? '상대가 나간 대화입니다.' :
                                    isGroup ? '입장 이후의 메시지가 여기에 표시돼요.' :
                                    `${employee.name} ${employee.position}님에게 첫 메시지를 보내보세요.`}
                            </li>
                        )}
                        {messages.map((item, index) => (
                            <Fragment key={item.id}>
                                {(!index || day(messages[index - 1]) !== day(item)) &&
                                    <li className="chat-day"><span className="chat-date">{day(item)}</span></li>}
                                <ChatMessage
                                    unread={unreadPeople(item, room.members)}
                                    item={{ ...item, meeting: meetings[item.id] }}
                                    timeHidden={continues(item, messages[index + 1])}
                                    isGroup={isGroup}
                                    myId={currentUser.id}
                                    onOpenSchedule={onOpenSchedule}
                                    onAddMeeting={() => setNewMeeting({ draft: meetings[item.id] ?? meetingDraft(room, item) })}
                                    meetingHidden={!preferences.schedule || (Boolean(meetings[item.id]) && skips.includes(skipKey(item.id, meetings[item.id])))}
                                    onSkipMeeting={() => setSkips(skipMeeting(currentUser, skipKey(item.id, meetings[item.id])))}
                                    onChange={onChangeMessage}
                                />
                            </Fragment>
                        ))}
                    </ul>

                    {panelText && (
                        <section className="tone-preview" aria-label="추천 답장">
                            <strong>
                                {hasTone && <>{relation} · {toneLevel} · </>}
                                추천 답장
                            </strong>
                            <p>{panelText}</p>
                            <button
                                type="button"
                                className="lux-btn lux-btn-alabaster"
                                onClick={() => {
                                    setInputText(panelText)
                                    inputRef.current?.focus()
                                }}
                            >
                                {hasTone ? '적용' : '입력창에 넣기'}
                            </button>
                        </section>
                    )}
                </div>

                {fileError && <p className="attachment-error" role="alert">{fileError}</p>}
                <ChatAttachments items={pendingFiles} onRemove={removeFile} />

                {preferences.nearby && <NearbyRestaurants
                    draft={inputText}
                    limit={MESSAGE_LIMIT}
                    onPick={(value) => {
                        setInputText(value)
                        inputRef.current?.focus({ preventScroll: true })
                    }}
                />}
                {aiEnabled && text && !alreadyApplied && (
                    <AiSuggestions
                        room={room}
                        text={inputText}
                        relation={aiRelation}
                        level={toneLevel}
                        contextKey={contextKey}
                        onPick={value => {
                            setApplied({ text: value, level: toneLevel, relation: aiRelation })
                            setInputText(value)
                            inputRef.current?.focus({ preventScroll: true })
                        }}
                    />
                )}
                <form className="chat-compose" onSubmit={handleSend}>
                    {!room.closed && <AttachButton onPick={pickFiles} />}
                    <label htmlFor="chatInput">메시지</label>
                    <input
                        id="chatInput"
                        onPaste={handlePaste}
                        maxLength={MESSAGE_LIMIT}
                        type="text"
                        value={inputText}
                        onChange={(e) => { setApplied(null); setInputText(e.target.value) }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && (!preferences.enter || e.nativeEvent.isComposing)) {
                                e.preventDefault()
                            }
                        }}
                        disabled={room.closed}
                        placeholder={room.closed ? '상대가 나간 대화입니다. 임직원조회에서 새 대화를 시작하세요.' : '메시지를 입력하세요'}
                        ref={inputRef}
                    />
                    <button
                        type="submit"
                        className="lux-btn lux-btn-obsidian chat-send-btn"
                        disabled={!canSend}
                    >
                        <span>{sending ? '전송 중' : '전송'}</span>
                        <svg
                            width="15"
                            height="15"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <path d="M12 19V5" />
                            <path d="m5 12 7-7 7 7" />
                        </svg>
                    </button>
                </form>
            </div>
        </div>
    )
}

export default Chat
