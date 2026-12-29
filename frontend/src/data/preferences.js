const defaults = { size: 'normal', urban: false, transparency: 40, wallpaper: '', enter: true, replies: true, nearby: true, schedule: true }
const key = user => 'workfit.preferences.v1.' + JSON.stringify([user.companyId, user.id])

function readPreferences(user) {
  const result = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem(key(user)))
    if (typeof saved?.wallpaper === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(saved.wallpaper)) {
      result.wallpaper = saved.wallpaper
    }
    for (const name of Object.keys(defaults)) {
      if (name === 'transparency') {
        const value = saved?.transparency
        if (Number.isInteger(value) && value >= 0 && value <= 100) result.transparency = value
        continue
      }
      if (name === 'wallpaper') continue
      if (name === 'size' ? ['small', 'normal', 'large'].includes(saved?.size)
        : typeof saved?.[name] === 'boolean') result[name] = saved[name]
    }
  } catch {
    return result
  }
  return result
}

function savePreferences(user, value) {
  localStorage.setItem(key(user), JSON.stringify(value))
}

export { defaults, readPreferences, savePreferences }
