import { resolveTone, toneOptions } from '../data/tones.js'

// 과거 브라우저 값은 이전 시에만 해석한다.
const aliases = new Map([['편한 말투', '평이한 말'], ['부드럽게', '평이한 말'], ['격식 강조', '높임말']])

// 기존 브라우저 데이터는 이전에만 사용한다. 미설정 관계를 임의로 만들지 않는다.
export async function migrateTones(data, save, confirmImport) {
  const { companyId, userId, relations, tones, defaultTone } = data
  const key = 'workfit.tones.v1.' + companyId + '.' + userId
  // 미설정·충돌 등으로 남긴 원본이 나중에 새 관계에 자동 적용되지 않도록 한다.
  const reviewed = key + '.reviewed'
  let raw, legacy
  try {
    raw = localStorage.getItem(key)
    if (!raw || localStorage.getItem(reviewed) === '1') return data
    legacy = JSON.parse(raw)
    if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) return { ...data, pending: true }
  } catch { return { ...data, pending: true } }

  const changes = {}
  for (const [id, level] of Object.entries(legacy)) {
    if (!Object.hasOwn(relations, id)) continue
    const relation = relations[id]
    const value = level === '균형' ? resolveTone(relation, null, defaultTone) : aliases.get(level) ?? level
    if (toneOptions(relation).includes(value)) changes[id] = value
  }
  const different = Object.keys(changes).filter(id => changes[id] !== tones[id])
  let result = data
  try {
    if (different.length && !await confirmImport(different.length)) {
      for (const id of different) delete changes[id]
    }
    const ids = Object.keys(changes)
    if (ids.length) {
      const saved = await save(changes, { relations, tones })
      if (saved.companyId !== companyId || saved.userId !== userId ||
          !ids.every(id => saved.relations[id] === relations[id] && saved.tones[id] === changes[id])) {
        return { ...data, pending: true }
      }
      result = saved
      if (localStorage.getItem(key) !== raw) return result
      for (const id of ids) delete legacy[id]
      if (Object.keys(legacy).length) localStorage.setItem(key, JSON.stringify(legacy))
      else localStorage.removeItem(key)
    }
    if (Object.keys(legacy).length) {
      localStorage.setItem(reviewed, '1')
      return { ...result, pending: true }
    }
  } catch { return { ...result, pending: true } }
  return result
}
