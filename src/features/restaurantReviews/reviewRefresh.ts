const eventName = 'ecafe:reviews-changed'
const senderId = crypto.randomUUID()
export function publishReviewChange(restaurantId: number) {
  if (typeof BroadcastChannel !== 'undefined') { const channel = new BroadcastChannel(eventName); channel.postMessage({ restaurantId, senderId }); channel.close() }
}
export function subscribeReviewChanges(restaurantId: number, refresh: () => void) {
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(eventName)
  if (channel) channel.onmessage = event => { if (event.data?.restaurantId === restaurantId && event.data.senderId !== senderId) refresh() }
  return () => channel?.close()
}
