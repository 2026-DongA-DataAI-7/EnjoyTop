// 배열 인덱스가 RELATIONS.RELATION_TYPE의 영구 코드다.
const pairs = [
  ['상사', '평이한 말'], ['상사', '높임말'],
  ['동료', '반말'], ['동료', '평이한 말'], ['동료', '높임말'],
  ['후배', '반말'], ['후배', '평이한 말'], ['후배', '높임말'],
]
const tones = new Map([['높임말', '합니다체'], ['평이한 말', '해요체'], ['반말', '해체']])

function encode(relation, tone) {
  return pairs.findIndex(([name, value]) => name === relation && value === tone)
}

function decode(code) {
  if (!Number.isInteger(code) || code < 0 || code >= pairs.length) throw new RangeError('Invalid RELATION_TYPE')
  const [relation, tone] = pairs[code]
  return { relation, tone }
}

function defaultTone(relation, companyTone) {
  return relation === '상사' || companyTone === '합쇼체' ? '높임말' : '평이한 말'
}

// 마이그레이션 마지막 DDL에서만 표시를 남긴다. 구 코드 0~2와 신 코드는 구별할 수 없다.
async function schemaReady(db) {
  const [rows] = await db.query(`SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='RELATIONS' AND COLUMN_NAME='RELATION_TYPE'
    AND DATA_TYPE='tinyint' AND COLUMN_COMMENT='workfit:relation-tone:v1'`)
  return rows.length === 1
}

module.exports = { encode, decode, tones, defaultTone, schemaReady }
