export function isAnnouncementInternalPath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048 || !value.startsWith('/') || value.startsWith('//') || /[\s\ufeff\u0000-\u001f\u007f-\u009f\\]/u.test(value)) return false
  let decoded: string
  try { decoded = decodeURIComponent(value) } catch { return false }
  // Decode once for validation, never for navigation; nested escapes are ambiguous.
  if (/[\s\ufeff\u0000-\u001f\u007f-\u009f\\%]/u.test(decoded) || decoded.startsWith('//') || /[?&#=](?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(decoded)) return false
  const pathname = decoded.split(/[?#]/, 1)[0]
  if (pathname.split('/').some(segment => segment === '.' || segment === '..')) return false
  try {
    const target = new URL(value, 'https://ecafe.invalid')
    return target.origin === 'https://ecafe.invalid' && !target.username && !target.password
  } catch { return false }
}
