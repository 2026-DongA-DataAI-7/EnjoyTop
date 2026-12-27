import { request } from './request'

// 관계는 DB에, 말투 강도는 DB에 칸이 없어 이 브라우저에 저장해요.
const toneKey = (user) => 'workfit.tones.v1.' + user.companyId + '.' + user.id
const levels = ['격식 강조', '균형', '부드럽게']

export const readRelations = async () => (await request('relations')).relations
export const saveRelations = async (relations) => (await request('relations', 'PUT', { relations })).relations

export function readTones(user) {
  try {
    const saved = JSON.parse(localStorage.getItem(toneKey(user))) ?? {}
    return Object.fromEntries(Object.entries(saved).filter(([, level]) => levels.includes(level)))
  } catch { return {} }
}

export function saveTones(user, tones) {
  try { localStorage.setItem(toneKey(user), JSON.stringify(tones)) }
  catch { /* 저장소가 막힌 브라우저에서는 지금 화면에서만 적용해요. */ }
}
