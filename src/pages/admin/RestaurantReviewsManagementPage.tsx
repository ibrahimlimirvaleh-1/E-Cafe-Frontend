import { Navigate, useParams, useSearchParams } from 'react-router-dom'

// The existing route's ReviewAccessGuard validates the selected manager scope first.
export function RestaurantReviewsManagementPage() {
  const { restaurantId = '' } = useParams(), [params] = useSearchParams(), reviewId = params.get('reviewId') || ''
  const query = /^[1-9]\d*$/.test(reviewId) && Number(reviewId) <= 2147483647 ? `?reviewId=${reviewId}` : ''
  return <Navigate replace to={`/restaurants/${restaurantId}${query}#restaurant-reviews`} />
}
