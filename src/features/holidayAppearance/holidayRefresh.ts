export const holidayChannel = 'ecafe.holiday.revision.v1'
export function publishHolidayRevision(revision: number) {
  try { const channel = new BroadcastChannel(holidayChannel); channel.postMessage({ revision }); channel.close() } catch { /* Focus/poll revalidation still works. */ }
}
