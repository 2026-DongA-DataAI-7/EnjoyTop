import { confirmAction } from '../data/feedback'
import { request } from './request'
import { migrateTones } from './legacyTones'

export function saveRelations(scope, relations, tones, expected) {
  const ids = new Set([...Object.keys(relations), ...Object.keys(tones)])
  const subset = values => Object.fromEntries([...ids].map(id => [id, values[id]]))
  return request('relations', 'PUT', { ...scope, relations, tones,
    expected: { relations: subset(expected.relations), tones: subset(expected.tones) },
  })
}

export async function readRelations(scope, active) {
  const data = await request('relations')
  if (data.companyId !== scope.companyId || data.userId !== scope.userId || !data.tones) {
    throw new Error('관계 설정 계정을 확인해 주세요.')
  }
  if (data.legacy || !active()) return data
  return migrateTones(data, (tones, expected) => saveRelations(scope, {}, tones, expected), async count => {
    const accepted = await confirmAction(
      '이 브라우저에 저장된 말투 ' + count + '건이 계정 설정과 달라요. 브라우저 말투로 바꿀까요? 취소하면 계정 설정을 유지해요.',
      '말투 이전', 'primary')
    if (!active()) throw new Error('로그인 계정이 변경됐어요.')
    return accepted
  })
}
