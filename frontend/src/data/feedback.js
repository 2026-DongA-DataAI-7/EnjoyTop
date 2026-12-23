// One notification host survives page transitions such as signup -> login.
export function notify(message) {
  if (message) window.dispatchEvent(new CustomEvent('workfit:notice', { detail: message }))
}

export function confirmAction(message, action) {
  return new Promise(resolve => {
    window.dispatchEvent(new CustomEvent('workfit:confirm', {
      detail: { message, action, resolve },
    }))
  })
}
