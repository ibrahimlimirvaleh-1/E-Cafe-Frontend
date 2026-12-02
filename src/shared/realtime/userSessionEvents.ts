import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr'
import { API_BASE_URL, getApiOrigin } from '../api/httpClient'
import { getAccessToken } from '../auth/tokenStorage'
import { dispatchOrderChanged } from './orderEvents'

export type RealtimeConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline'

type UserSessionEventsOptions = {
  onUserDeactivated: (message: string) => void
  onUserRoleChanged: (message: string) => void
  onRestaurantAccessChanged: (payload: RestaurantAccessChangedPayload) => void
  onNotificationsChanged: () => void
  onConnectionRestored?: () => void
  onConnectionStatusChange?: (status: RealtimeConnectionStatus) => void
  accessTokenFactory?: () => string | Promise<string>
  shouldReconnect?: () => boolean
}

type UserEventPayload = {
  message?: string
}

export type RestaurantAccessChangedPayload = {
  restaurantId?: number
  reason?: string
  message?: string
  occurredAtUtc?: string
}

const USER_EVENTS_HUB_PATH = '/hubs/user-events'
const USER_DEACTIVATED_EVENT = 'UserDeactivated'
const USER_ROLE_CHANGED_EVENT = 'UserRoleChanged'
const RESTAURANT_ACCESS_CHANGED_EVENT = 'RestaurantAccessChanged'
const NOTIFICATIONS_CHANGED_EVENT = 'NotificationsChanged'
const ORDER_CHANGED_HUB_EVENT = 'OrderChanged'
const DEFAULT_DEACTIVATION_MESSAGE = 'Hesabınız deaktiv edilib. Sistemə girişiniz dayandırıldı.'
const DEFAULT_ROLE_CHANGED_MESSAGE = 'Rolunuz dəyişdirildi. Sessiya məlumatları yenilənir.'

export function createUserSessionEventsConnection({
  onUserDeactivated,
  onUserRoleChanged,
  onRestaurantAccessChanged,
  onNotificationsChanged,
  onConnectionRestored,
  onConnectionStatusChange,
  accessTokenFactory = () => getAccessToken() ?? '',
  shouldReconnect = () => true,
}: UserSessionEventsOptions) {
  const connection = new HubConnectionBuilder()
    .withUrl(getUserEventsHubUrl(), {
      accessTokenFactory,
    })
    .withAutomaticReconnect({
      nextRetryDelayInMilliseconds: ({ previousRetryCount }) =>
        !shouldReconnect() || previousRetryCount >= 6 ? null : previousRetryCount === 0 ? 0 : Math.min(30000, 2000 * 2 ** Math.min(previousRetryCount - 1, 4)),
    })
    .configureLogging(import.meta.env.DEV ? LogLevel.Information : LogLevel.Warning)
    .build()

  connection.onreconnecting(() => onConnectionStatusChange?.('reconnecting'))
  connection.onclose(() => onConnectionStatusChange?.('offline'))
  connection.onreconnected(() => {
    onConnectionStatusChange?.('connected')
    onConnectionRestored?.()
    onNotificationsChanged()
  })

  connection.on(NOTIFICATIONS_CHANGED_EVENT, onNotificationsChanged)
  connection.on(ORDER_CHANGED_HUB_EVENT, dispatchOrderChanged)

  connection.on(USER_DEACTIVATED_EVENT, (payload?: UserEventPayload) => {
    onUserDeactivated(payload?.message?.trim() || DEFAULT_DEACTIVATION_MESSAGE)
  })

  connection.on(USER_ROLE_CHANGED_EVENT, (payload?: UserEventPayload) => {
    onUserRoleChanged(payload?.message?.trim() || DEFAULT_ROLE_CHANGED_MESSAGE)
  })

  connection.on(RESTAURANT_ACCESS_CHANGED_EVENT, (payload?: RestaurantAccessChangedPayload) => {
    onRestaurantAccessChanged({
      ...payload,
      message: payload?.message?.trim(),
    })
  })

  return connection
}

function getUserEventsHubUrl() {
  if (/^https?:\/\//i.test(API_BASE_URL)) {
    return `${getApiOrigin()}${USER_EVENTS_HUB_PATH}`
  }

  return USER_EVENTS_HUB_PATH
}
