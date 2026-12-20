import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

const compiled = buildSync({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: "export * from './src/features/announcements/announcementInternalPath'; export * from './src/features/announcements/announcementApi'; export * from './src/features/announcements/announcementRecovery'; export * from './src/features/announcements/announcementEditorStorage'" }, bundle: true, write: false, platform: 'node', format: 'cjs', define: { 'import.meta.env': '{}' } }).outputFiles[0].text
const module = { exports: {} }
new Function('module', 'exports', 'require', compiled)(module, module.exports, createRequire(import.meta.url))
const { isAnnouncementInternalPath } = module.exports
const c = module.exports
let checks = 0
for (const value of ['/', '/account', '/restaurants/12#restaurant-reviews', '/orders?view=closed&page=2', '/admin/new-feature', '/restaurants/12?name=%C3%87inar']) {
  assert.equal(isAnnouncementInternalPath(value), true, value); checks++
}
for (const value of [null, undefined, 12, '', 'account', 'https://evil.test', 'http://ecafe.invalid/', '//evil.test', '///evil.test', 'javascript:alert(1)', 'data:text/html,test', '/\\evil.test', '/%5cevil.test', '/%2f%2fevil.test', '/%252f%252fevil.test', '/%255cevil.test', '/%0aevil', '/%09evil', '/%00evil', '/a/../b', '/a/%2e%2e/b', ' /account', '/account ', '/bad%escape', '/%E0%A4%A']) {
  assert.equal(isAnnouncementInternalPath(value), false, String(value)); checks++
}
for (const value of ['/a?next=https%3A%2F%2Fevil.test', '/a#javascript:alert(1)', '/a?next=%2F%2Fevil.test', '/a#to=data:text/plain,no', '/a\u0085b', '/a%85b', '/a?literal=%25', '/' + 'a'.repeat(2048)]) { assert.equal(isAnnouncementInternalPath(value), false); checks++ }
assert.equal(isAnnouncementInternalPath('/' + 'a'.repeat(2047)), true); checks++
const time = '2026-12-18T00:00:00Z', texts = ['az', 'en', 'ru'].map(language => ({ language, title: 'Title', body: 'Body' }))
const legacy = { id: 1, version: 1, destination: 'CustomerProfile', roleIds: [5], texts, createdAtUtc: time, updatedAtUtc: null, publishedAtUtc: null, expiresAtUtc: null, isPublished: false }
const internal = { ...legacy, destination: 'InternalLink', roleIds: [1, 2, 3, 4, 5, 6], restaurantId: 88, targetPath: '/restaurants/88#restaurant-reviews' }
for (const targetPath of ['/account\ufeff', '/account%EF%BB%BF']) {
  assert.equal(isAnnouncementInternalPath(targetPath), false); checks++
  assert.throws(() => c.parseAdminAnnouncement({ ...internal, targetPath })); checks++
  assert.throws(() => c.parsePending({ roleId: 5, restaurantId: null, hasMore: false, items: [{ id: 1, version: 1, title: 'Title', body: 'Body', destination: 'InternalLink', restaurantId: 88, targetPath, publishedAtUtc: time }] })); checks++
  assert.equal(c.announcementTarget('InternalLink', 5, null, targetPath), ''); checks++
}
for (const targetPath of ['/restaurants/%C3%A7inar', '/account?tab=r%C9%99yl%C9%99r#rating']) { assert.equal(isAnnouncementInternalPath(targetPath), true); checks++ }
assert.equal(c.parseAdminAnnouncement(legacy).targetPath, null); checks++
assert.equal(c.parseAdminAnnouncement(legacy).restaurantId, null); checks++
assert.deepEqual(c.parseAdminAnnouncement(internal), internal); checks++
for (const roleId of [1, 2, 3, 4, 5, 6]) {
  const item = { id: 1, version: 1, title: 'Title', body: 'Body', destination: 'InternalLink', restaurantId: 88, targetPath: internal.targetPath, publishedAtUtc: time }
  assert.equal(c.parsePending({ roleId, restaurantId: [1, 5].includes(roleId) ? null : 1, items: [item], hasMore: false }).items[0].restaurantId, 88); checks++
  assert.equal(c.announcementTarget('InternalLink', roleId, 1, internal.targetPath), internal.targetPath); checks++
}
for (const invalid of [{ targetPath: null }, { targetPath: '//evil.test' }, { targetPath: '/a?next=javascript:bad' }, { restaurantId: 0 }, { restaurantId: '88' }, { roleIds: [5, 5] }, { roleIds: [7] }]) { assert.throws(() => c.parseAdminAnnouncement({ ...internal, ...invalid })); checks++ }
assert.throws(() => c.parseAdminAnnouncement({ ...legacy, restaurantId: 88 })); checks++
assert.equal(c.announcementTarget('InternalLink', 5, null, '//evil.test'), ''); checks++
assert.equal(c.announcementTarget('Inventory', 5, 88), ''); checks++
assert.equal(c.announcementTarget('Inventory', 3, 88), '/admin/inventory?restaurantId=88'); checks++
const stored = new Map(); globalThis.sessionStorage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key) }
const draft = c.parseAnnouncementDraft(internal), value = { nonce: '11111111-1111-1111-1111-111111111111', action: 'save', draft, existing: null }
const pending = c.saveAnnouncementRecovery('scope-a', value)
assert.deepEqual(c.readAnnouncementRecovery('scope-a'), pending); checks++
assert.equal(c.readAnnouncementRecovery('scope-b'), null); checks++
assert.throws(() => c.saveAnnouncementRecovery('scope-a', { ...value, nonce: '22222222-2222-2222-2222-222222222222' })); checks++
assert.throws(() => c.clearAnnouncementRecovery('scope-a', { ...pending, draft: { ...draft, targetPath: '/other' } })); checks++
c.clearAnnouncementRecovery('scope-a', pending); assert.equal(c.readAnnouncementRecovery('scope-a'), null); checks++
const legacyPending = c.saveAnnouncementRecovery('legacy-edit', { ...value, draft: c.parseAnnouncementDraft(legacy), existing: c.parseAdminAnnouncement(legacy) })
assert.deepEqual(c.readAnnouncementRecovery('legacy-edit'), legacyPending); checks++
c.clearAnnouncementRecovery('legacy-edit', legacyPending)
const editorKey = 'ecafe.announcementEditor.v1:42:session-a'
for (const targetPath of ['', 'not-yet-a-valid-path', '/account?next=javascript:bad']) {
  const editor = { draft: { ...draft, targetPath, roleIds: [], texts: texts.map(t => ({ ...t, title: '', body: '' })) }, existing: null, expiry: '', language: 'ru' }
  c.saveAnnouncementEditor(editorKey, editor)
  assert.deepEqual(c.readAnnouncementEditor(editorKey), editor); checks++
  assert.throws(() => c.parseAnnouncementDraft(editor.draft)); checks++
}
const editor = { draft: c.parseAnnouncementDraft(legacy), existing: c.parseAdminAnnouncement(legacy), expiry: '2027-01-01T12:30', language: 'en' }
c.saveAnnouncementEditor(editorKey, editor)
assert.deepEqual(c.readAnnouncementEditor(editorKey), editor); checks++
assert.equal(c.readAnnouncementEditor('ecafe.announcementEditor.v1:42:session-b'), null); checks++
assert.equal(c.readAnnouncementEditor('ecafe.announcementEditor.v1:84:session-a'), null); checks++
const simultaneous = c.saveAnnouncementRecovery('ecafe.announcementWrite.v1:42:session-a', value)
c.clearAnnouncementEditor(editorKey)
assert.deepEqual(c.readAnnouncementRecovery('ecafe.announcementWrite.v1:42:session-a'), simultaneous); checks++
assert.equal(c.readAnnouncementEditor(editorKey), null); checks++
for (const invalid of [{ language: 'xx' }, { expiry: 'x'.repeat(33) }, { draft: { ...draft, roleIds: [5, 5] } }, { draft: { ...draft, roleIds: [7] } }, { draft: { ...draft, restaurantId: 0 } }, { draft: { ...draft, targetPath: 'x'.repeat(2049) } }, { existing: { ...internal, version: 0 } }]) {
  assert.throws(() => c.saveAnnouncementEditor(editorKey, { ...editor, ...invalid })); checks++
}
stored.set(editorKey, '{broken')
assert.throws(() => c.readAnnouncementEditor(editorKey)); checks++
c.clearAnnouncementEditor(editorKey)
assert.throws(() => c.parseAdminAnnouncement({ ...internal, restaurantId: undefined })); checks++
const calls = [], originalFetch = globalThis.fetch
let response
globalThis.fetch = async (url, options) => { calls.push({ url: String(url), options }); return new Response(JSON.stringify({ data: response }), { status: 200, headers: { 'Content-Type': 'application/json' } }) }
try {
  response = { roleIds: [1, 2, 3, 4, 5, 6], maximumTargetPathLength: 2048, maximumTitleLength: 120, maximumBodyLength: 600 }
  assert.deepEqual(await c.announcementApi.capabilities(), response); checks++
  response = { items: [{ id: 31, name: 'Restaurant' }], hasMore: true, nextAfterId: 31 }
  assert.deepEqual(await c.announcementApi.restaurants(' Tea ', 30), response); checks++
  assert.ok(calls.at(-1).url.endsWith('/admin/announcements/restaurants?search=Tea&afterId=30')); checks++
  response = { id: 88, name: 'Selected outside current page' }
  assert.deepEqual(await c.announcementApi.restaurant(88), response); checks++
  response = { id: 89, name: 'Wrong target' }; await assert.rejects(c.announcementApi.restaurant(88)); checks++
  for (const responseValue of [{ items: [{ id: 29, name: 'Old' }], hasMore: false, nextAfterId: null }, { items: [{ id: 31, name: 'A' }, { id: 31, name: 'B' }], hasMore: false, nextAfterId: null }, { items: [{ id: 31, name: 'A' }], hasMore: true, nextAfterId: 32 }]) {
    response = responseValue; await assert.rejects(c.announcementApi.restaurants('', 30)); checks++
  }
  const policy = { fileTypeId: 81, maximumBytes: 128, extensions: ['.jpg'], contentTypes: ['image/jpeg'] }
  response = { roleIds: [1, 2, 3, 4, 5, 6], maximumTargetPathLength: 2048, maximumTitleLength: 120, maximumBodyLength: 600, maximumButtonLabelLength: 120, image: policy }
  assert.deepEqual(await c.announcementApi.capabilities(), response); checks++
  for (const image of [{ ...policy, fileTypeId: 0 }, { ...policy, extensions: ['.svg'] }, { ...policy, contentTypes: ['text/html'] }, { ...policy, maximumBytes: 0 }]) {
    response = { ...response, image }; await assert.rejects(c.announcementApi.capabilities()); checks++
  }
  for (const buttonLabel of [null, '', 'Read reviews', 'Рассмотреть отзывы']) {
    const extra = { ...internal, imageFileId: 91, imageUrl: '/api/v1/admin/announcements/1/image?version=1', texts: texts.map(t => ({ ...t, buttonLabel })) }
    assert.deepEqual(c.parseAdminAnnouncement(extra), extra); checks++
    const parsed = c.parseAnnouncementDraft(extra)
    assert.equal(parsed.imageFileId, 91); checks++
    assert.equal(parsed.texts.every(t => Object.hasOwn(t, 'buttonLabel')), true); checks++
    assert.equal(Object.hasOwn(parsed, 'imageUrl'), false); checks++
  }
  for (const imageUrl of ['https://evil.test/image', '/api/v1/admin/announcements/2/image?version=1', '/api/v1/admin/announcements/1/image?version=2', '/api/v1/files/91/view']) {
    assert.throws(() => c.parseAdminAnnouncement({ ...internal, imageUrl })); checks++
  }
  for (const buttonLabel of ['x'.repeat(121), '<script>bad</script>', 12, 'line\nbreak', 'tab\tlabel', 'control\u0085label']) { assert.throws(() => c.parseAdminAnnouncement({ ...internal, texts: texts.map(t => ({ ...t, buttonLabel })) })); checks++ }
  assert.equal(Object.hasOwn(c.parseAnnouncementDraft(internal), 'imageFileId'), false); checks++
  assert.equal(c.parseAnnouncementDraft(internal).texts.some(t => Object.hasOwn(t, 'buttonLabel')), false); checks++
  const oldIntent = c.saveAnnouncementRecovery('old-omitted-media', value)
  assert.equal(JSON.stringify(c.readAnnouncementRecovery('old-omitted-media')), JSON.stringify(oldIntent)); checks++
  assert.equal(Object.hasOwn(oldIntent.draft, 'imageFileId'), false); checks++
  response = { id: 91 }
  assert.equal(await c.announcementApi.upload(new File(['test'], 'image.jpg', { type: 'image/jpeg' }), policy, new AbortController().signal), 91); checks++
  assert.ok(calls.at(-1).url.endsWith('/api/v1/file/upload')); checks++
  assert.equal(calls.at(-1).options.body.get('FileTypeId'), '81'); checks++
  assert.equal(calls.at(-1).options.body.get('File').name, 'image.jpg'); checks++
  const uploadCount = calls.length
  for (const file of [new File(['bad'], 'bad.svg', { type: 'image/svg+xml' }), new File(['x'.repeat(129)], 'large.jpg', { type: 'image/jpeg' })]) { await assert.rejects(c.announcementApi.upload(file, policy, new AbortController().signal)); checks++ }
  assert.equal(calls.length, uploadCount); checks++
  response = { id: '91' }
  await assert.rejects(c.announcementApi.upload(new File(['test'], 'image.jpg', { type: 'image/jpeg' }), policy, new AbortController().signal)); checks++
  const changed = { ...internal, texts: texts.map(t => ({ ...t, buttonLabel: 'Custom label' })), imageFileId: 91 }
  response = internal
  await assert.rejects(c.announcementApi.save(c.parseAnnouncementDraft(changed), internal)); checks++
  response = { ...changed, imageUrl: '/api/v1/admin/announcements/1/image?version=1' }
  assert.equal((await c.announcementApi.save(c.parseAnnouncementDraft(changed), internal)).imageFileId, 91); checks++
  const clear = { ...changed, imageFileId: null, texts: texts.map(t => ({ ...t, buttonLabel: null })) }
  response = { ...clear, imageUrl: null }
  assert.equal((await c.announcementApi.save(c.parseAnnouncementDraft(clear), changed)).imageFileId, null); checks++
  assert.equal(calls.filter(call => !call.url.endsWith('/file/upload')).every(call => call.options.cache === 'no-store'), true); checks++
} finally { globalThis.fetch = originalFetch; delete globalThis.sessionStorage }
console.log(`PASS ${checks} internal path, audience, legacy, recovery and mocked HTTP contract checks; no real API/backend claim`)
