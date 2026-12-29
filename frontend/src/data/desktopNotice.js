// 브라우저를 최소화했거나 다른 프로그램을 쓰는 동안 윈도우 알림을 띄워요.
const askedKey = 'workfit.desktopNotice.asked'

// 'granted' 허용, 'denied' 차단, 'default' 아직 안 물어봄, 'unsupported' 쓸 수 없음(http 주소 등)
export const desktopState = () =>
  window.isSecureContext && 'Notification' in window ? Notification.permission : 'unsupported'

// 권한 창은 사용자가 버튼을 눌렀을 때만 띄울 수 있어요.
export async function askDesktop() {
  try { await Notification.requestPermission() } catch { /* 지원하지 않는 브라우저 */ }
  return desktopState()
}

// 알림을 켤지 처음 한 번만 물어봐요. 휴대폰 브라우저는 이 방식의 알림을 지원하지 않아 묻지 않아요.
export function shouldAskDesktop() {
  if (desktopState() !== 'default' || !matchMedia('(hover: hover) and (pointer: fine)').matches) return false
  try { return !localStorage.getItem(askedKey) } catch { return false }
}
export function rememberAsked() {
  try { localStorage.setItem(askedKey, '1') } catch { /* 저장하지 못하면 다음에 다시 물어봐요. */ }
}

export function showDesktop({ title, body, icon, tag, onClick }) {
  // WORKFIT 창을 쓰고 있을 때는 화면 안의 알림으로 충분해요.
  if (desktopState() !== 'granted' || (!document.hidden && document.hasFocus())) return
  try {
    // tag가 같은 알림은 쌓이지 않고 최신 메시지로 바뀌어요.
    const notice = new Notification(title, { body, icon: icon || undefined, tag, renotify: true })
    notice.onclick = () => {
      window.focus()
      notice.close()
      onClick()
    }
  } catch { /* 알림을 못 띄워도 채팅은 계속 동작해요. */ }
}
