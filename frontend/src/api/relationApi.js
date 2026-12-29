import { request } from './request'

// 관계와 말투는 '동료 + 반말'처럼 한 값으로 DB에 저장해요.
export const readRelations = async () => (await request('relations')).relations
export const saveRelations = async (relations) => (await request('relations', 'PUT', { relations })).relations
