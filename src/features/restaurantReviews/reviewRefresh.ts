const eventName = 'ecafe:reviews-changed'
const senderId = crypto.randomUUID()
export function publishReviewChange(restaurantId: number, name = eventName) {
  if (typeof BroadcastChannel !== 'undefined') { const channel = new BroadcastChannel(name); channel.postMessage({ restaurantId, senderId }); channel.close() }
}
export function subscribeReviewChanges(restaurantId: number, refresh: () => void, name = eventName) {
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(name)
  if (channel) channel.onmessage = event => { if (event.data?.restaurantId === restaurantId && event.data.senderId !== senderId) refresh() }
  return () => channel?.close()
}
