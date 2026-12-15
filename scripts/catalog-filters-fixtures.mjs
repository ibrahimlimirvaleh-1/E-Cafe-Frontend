// Synthetic, local-only catalog; never imported by application code.
export const catalogGroups = [{ id: 1, name: 'QA Coffee Group' }, { id: 2, name: 'QA Dining Group' }, { id: 99, name: 'QA Remote Branches' }]
export const catalogRestaurants = Array.from({ length: 25 }, (_, i) => {
  const id = i + 1, restaurantGroupId = id === 25 ? 99 : id % 4 === 0 ? null : id % 2 + 1
  return { id, name: id === 3 ? 'QA Coffee House with a longer restaurant and branch name 3' : `QA ${id % 2 ? 'Coffee House' : 'Restaurant'} ${id}`, location: id === 3 ? 'Synthetic long address, district and street information 3' : `Synthetic address ${id}`, phone: id === 4 ? '' : '+994 00 000 00 00', branchName: `Branch ${id}`, restaurantGroupId, restaurantGroupName: catalogGroups.find(g => g.id === restaurantGroupId)?.name ?? null,
    timeZone: id === 1 ? 'Pacific/Honolulu' : 'Asia/Baku', isOpen: id % 2 === 1, openStatus: id % 2 ? 'Open' : 'Closed', todayWorkingHours: { dayOfWeek: 1, opensAt: '09:00:00', closesAt: '23:00:00', isClosed: false, closeDayOffset: 0 },
    depositAmount: [0, 12, 25][i % 3], depositDate: id === 1 ? '2026-12-13' : '2026-12-14', imageUrls: id === 4 ? [] : [`/__catalog_photos__/restaurant-${i % 3 + 1}.png`] }
})
export function catalogFixturePage(params) {
  const pageNumber = Number(params.get('PageNumber') || 1), pageSize = Number(params.get('PageSize') || 10)
  const items = catalogRestaurants.map(r => ({ ...r, depositDate: params.get('ReservationDate') || r.depositDate,
    depositAmount: params.get('ReservationDate') === '2026-12-20' ? r.depositAmount + 3 : r.depositAmount }))
    .filter(r => (!params.get('Search') || `${r.name} ${r.location}`.toLowerCase().includes(params.get('Search').toLowerCase())) &&
      (params.get('OpenNow') !== 'true' || r.isOpen) && (params.get('DepositFreeOnly') !== 'true' || r.depositAmount === 0) &&
      (!params.has('MaxDepositAmount') || r.depositAmount <= Number(params.get('MaxDepositAmount'))) &&
      (!params.has('RestaurantGroupId') || r.restaurantGroupId === Number(params.get('RestaurantGroupId'))))
  const totalCount = items.length, totalPages = Math.ceil(totalCount / pageSize)
  return { items: items.slice((pageNumber - 1) * pageSize, pageNumber * pageSize), pageIndex: pageNumber, totalCount, totalPages, hasPreviousPage: pageNumber > 1, hasNextPage: pageNumber < totalPages }
}
