// Capture and remove the secret before router/auth/localization can observe the URL.
let token = ''
if (typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '').toLowerCase() === '/campaign-email/unsubscribe') {
  const values = new URLSearchParams(window.location.hash.slice(1)).getAll('token')
  token = values.length === 1 && values[0].trim() && values[0].length <= 2048 ? values[0] : ''
  window.history.replaceState(null, '', '/campaign-email/unsubscribe')
}
export function readCampaignUnsubscribeToken() { return token }
export function discardCampaignUnsubscribeToken() { token = '' }
