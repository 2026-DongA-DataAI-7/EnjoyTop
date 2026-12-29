// 관계 설정에서 고르는 값. backend/relationTypes.js와 같은 이름이어야 해요.
export const relationOptions = [
  '상사 + 평이한 말',
  '상사 + 높임말',
  '동료 + 반말',
  '동료 + 평이한 말',
  '동료 + 높임말',
  '후배 + 반말',
  '후배 + 평이한 말',
  '후배 + 높임말',
]

// '동료 + 반말' → { relation: '동료', tone: '반말' }
// 관계를 정하지 않은 직원과 단체방은 회사의 기본 문체를 써요.
export function splitRelation(value, defaultTone) {
  if (!value) return { relation: null, tone: defaultTone === '합쇼체' ? '높임말' : '평이한 말' }
  const [relation, tone] = value.split(' + ')
  return { relation, tone }
}
