const polite = ['평이한 말', '높임말']
const all = ['반말', ...polite]
const styles = { 반말: '해체', '평이한 말': '해요체', 높임말: '합니다체' }

export const toneLabel = tone => tone + ' (' + styles[tone] + ')'

export function toneOptions(relation) {
  return ['동료', '후배'].includes(relation) ? all : polite
}

export function resolveTone(relation, tone, defaultTone) {
  if (toneOptions(relation).includes(tone)) return tone
  return relation === '상사' || defaultTone === '합쇼체' ? '높임말' : '평이한 말'
}
