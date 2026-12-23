import { confirmAction } from '../data/feedback'
import { useRef } from 'react'
import { employees } from '../data/organization'
import { canLeaveRoom, getMemberActions, getRoomRole } from '../data/roomMembers'
import '../styles/RoomMembers.css'

// 채팅방 역할 이름
const roleNames = {
  owner: '방장',
  manager: '방 관리자',
  member: '참여자',
}

export const LeaveRoom = ({ room, onLeave }) => {
  const dialog = useRef(null)
  const group = room.type === 'group'
  return <>
    <button type="button" className="exit-room" aria-haspopup="dialog"
      onClick={() => dialog.current.showModal()}>
      {group ? '채팅방 나가기' : '나가기'}
    </button>
    <dialog className="room-members exit-confirm" ref={dialog} aria-labelledby="exit-title">
      <h2 id="exit-title">채팅방에서 나갈까요?</h2>
      <strong>{group ? room.name : room.employee.name + '님과의 대화'}</strong>
      <p>이 기기에서 이 방의 대화 내역과 작성 중인 메시지, 첨부파일, 고정 및 즐겨찾기 설정이 사라져요. 나간 뒤에는 복구할 수 없어요.</p>
      <div>
        <button type="button" onClick={() => dialog.current.close()}>취소</button>
        <button type="button" className="exit-room" onClick={() => {
          dialog.current.close()
          onLeave()
        }}>나가기</button>
      </div>
    </dialog>
  </>
}

const RoomMembers = ({
  room,
  currentUser,
  onOpen,
  onMemberAction
}) => {

  const dialogRef = useRef(null)

  // 참여자 목록 열기
  const openMembers = () => {
    onOpen()
    dialogRef.current.showModal()
  }

  // 참여자 강제 퇴장
  const removeMember = async (userId, name) => {
    if (await confirmAction(`${name}님을 이 단체방에서 내보낼까요?`, '참여자 내보내기')) {
      onMemberAction(userId, 'remove')
    }
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={openMembers}
      >
        참여자
      </button>

      <dialog
        className="room-members"
        ref={dialogRef}
        aria-labelledby="membersTitle"
      >

        <div className="members-heading">
          <h2 id="membersTitle">
            참여자
            <span aria-live="polite">
              {room.members.length} / {room.maxMembers}명
            </span>
          </h2>

          <button
            type="button"
            onClick={() => dialogRef.current.close()}
          >
            닫기
          </button>
        </div>

        <p>
          방 관리자는 직원을 초대하거나 일반 참여자를 내보낼 수 있어요.
        </p>

        <ul>
          {room.members.map(({ userId }) => {

            const isMe = currentUser.id === userId

            const person = isMe
              ? currentUser
              : employees.find((item) => item.id === userId)

            const name = person?.name ?? `사용자 ${userId}`

            const role = getRoomRole(room, userId)

            const actions = getMemberActions(
              room,
              currentUser.id,
              userId
            )

            return (
              <li key={userId}>

                <span
                  className="members-avatar"
                  aria-hidden="true"
                >
                  {name.slice(0, 1)}
                </span>

                <div className="members-person">
                  <strong>
                    {name}{isMe && ' (나)'}
                  </strong>

                  <span data-role={role}>
                    {roleNames[role]}
                  </span>
                </div>

                {/* 관리 권한 위임 및 회수 */}
                {(actions.grant || actions.revoke) && (
                  <button
                    type="button"
                    className="members-permission"
                    aria-label={`${name} 관리 권한 ${actions.grant ? '위임' : '회수'}`}
                    onClick={() =>
                      onMemberAction(
                        userId,
                        actions.grant ? 'grant' : 'revoke'
                      )
                    }
                  >
                    {actions.grant ? '권한 위임' : '권한 회수'}
                  </button>
                )}

                {/* 방장 넘기기 */}
                {actions.transfer && (
                  <button
                    type="button"
                    className="members-permission"
                    aria-label={`${name}님에게 방장 넘기기`}
                    onClick={async () => {
                      if (await confirmAction(
                        `${name}님에게 방장을 넘기면 나는 일반 참여자가 돼요. 계속할까요?`, '방장 넘기기'
                      )) {
                        onMemberAction(userId, 'transfer')
                      }
                    }}
                  >
                    방장 넘기기
                  </button>
                )}
                {/* 강제 퇴장 */}
                {actions.remove && (
                  <button
                    type="button"
                    className="members-remove"
                    aria-label={`${name} 내보내기`}
                    onClick={() => removeMember(userId, name)}
                  >
                    내보내기
                  </button>
                )}

              </li>
            )
          })}
        </ul>
        {/* 채팅방 나가기 */}
        {canLeaveRoom(room, currentUser.id) ? (
          <LeaveRoom room={room} onLeave={() => onMemberAction(currentUser.id, 'leave')} />
        ) : (
          <p>다른 참여자에게 방장을 넘긴 후 나갈 수 있어요.</p>
        )}
      </dialog>
    </>
  )
}

export default RoomMembers