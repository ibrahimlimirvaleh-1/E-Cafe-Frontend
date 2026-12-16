import { discoveryFixtureState, discoveryResponse } from './campaign-discovery-fixtures.mjs'
export const fixtureHolidayKeys = ['newyear','novruz','ramazan','qurban','womens_day','victory_may','independence','national_salvation','armed_forces','sovereignty','independence_restoration','victory_november','flag_day','constitution','national_revival','solidarity']
export function holidayFixtureState() {
  return Object.assign(discoveryFixtureState(), { role: 1, holiday: { enabled: false, presetKey: null, revision: 0, updatedAt: null, presetKeys: fixtureHolidayKeys }, holidayCalls: [], holidayFailRead: 0, holidayFailWrite: 0, publicFail: 0, freshness: 'current', dropHolidayWrite: false })
}
export function holidayResponse(state, url, method, body, headers) {
  const admin = url.pathname === '/api/v1/platform/appearance/holiday', pub = url.pathname === '/api/v1/public/appearance/holiday'
  if (!admin && !pub) return discoveryResponse(state, url, method, body, headers)
  state.holidayCalls.push({ path: url.pathname, method, body })
  if (pub) {
    if (state.publicFail) return { status: state.publicFail, code: 'Unavailable' }
    if (state.freshness === 'unavailable') return { status: 200, data: { enabled: false, presetKey: null, revision: null, freshness: 'unavailable' } }
    return { status: 200, data: { enabled: state.holiday.enabled, presetKey: state.holiday.enabled ? state.holiday.presetKey : null, revision: state.holiday.revision, freshness: state.freshness } }
  }
  if (state.role !== 1 || !headers.authorization) return { status: 403, code: 'AccessDenied' }
  if (method === 'GET') return state.holidayFailRead ? { status: state.holidayFailRead, code: 'AccessDenied' } : { status: 200, data: structuredClone(state.holiday) }
  if (state.holidayFailWrite) return { status: state.holidayFailWrite, code: state.holidayFailWrite === 409 ? 'SiteHolidayChanged' : 'SessionInvalid' }
  if (body.expectedRevision !== state.holiday.revision) return { status: 409, code: 'SiteHolidayChanged' }
  if (typeof body.enabled !== 'boolean' || !Object.hasOwn(body, 'presetKey') || !(body.presetKey === null || fixtureHolidayKeys.includes(body.presetKey)) || body.enabled && !body.presetKey) return { status: 400, code: 'SiteHolidayInvalid' }
  if (state.holiday.enabled !== body.enabled || state.holiday.presetKey !== body.presetKey) state.holiday = { ...state.holiday, enabled: body.enabled, presetKey: body.presetKey, revision: state.holiday.revision + 1, updatedAt: '2026-12-16T12:00:00+00:00' }
  return { status: 200, data: structuredClone(state.holiday) }
}
