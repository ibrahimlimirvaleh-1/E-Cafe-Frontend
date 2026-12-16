import { i18n } from '../shared/i18n/i18n'
import { lazy, Suspense, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Route, Routes, useParams, useSearchParams } from 'react-router-dom'
import type { ReactNode } from 'react'
import { RequireAuth } from '../shared/auth/RequireAuth'
import { useAuth } from '../shared/auth/AuthContext'
import { AdminRoleIds, RoleIds, getHomePathForUser, isInRole } from '../shared/auth/authz'
import { adminRouteConfig } from '../shared/config/adminRoutes'
import { adminModulePermissions, canAccessAdminModule } from '../shared/config/adminPermissions'
import { AdminShell } from '../shared/layout/AdminShell'
import { AuthShell } from '../shared/layout/AuthShell'
import { SiteShell } from '../shared/layout/SiteShell'

import { StaffShell } from '../shared/layout/StaffShell'
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage'
import { AdminModuleActionPage } from '../pages/admin/AdminModuleActionPage'
import { AdminModuleDetailPage } from '../pages/admin/AdminModuleDetailPage'
import { AdminModuleFormPage } from '../pages/admin/AdminModuleFormPage'
import { AdminModuleListPage } from '../pages/admin/AdminModuleListPage'
import { AuditLogPage } from '../pages/admin/AuditLogPage'
import { WorkspaceOrdersPage } from '../pages/admin/WorkspaceOrdersPage'
import { ManagerRefundPage } from '../pages/admin/ManagerRefundPage'
import { ContractDetailPage } from '../pages/admin/contracts/ContractDetailPage'
import { ContractFormPage } from '../pages/admin/contracts/ContractFormPage'
import { ContractListPage } from '../pages/admin/contracts/ContractListPage'
import { InventoryCreatePage, InventoryManagementPage, InventoryMovementCreatePage, InventoryMovementsPage, RecipeCreatePage, RecipeManagementPage } from '../pages/admin/InventoryManagementPage'
import { CategoryCreatePage, MenuItemCreatePage, MenuManagementPage } from '../pages/admin/MenuManagementPage'
import { RestaurantGroupCreatePage, RestaurantGroupsPage } from '../pages/admin/RestaurantGroupsPage'
import { RestaurantDetailPage } from '../pages/admin/RestaurantDetailPage'
import { ReservationPreselectionSettingsPage } from '../pages/admin/ReservationPreselectionSettingsPage'
import { RestaurantReservationDetailPage } from '../pages/admin/RestaurantReservationDetailPage'
import { RestaurantReservationsPage } from '../pages/admin/RestaurantReservationsPage'
import { RestaurantEditPage } from '../pages/admin/RestaurantEditPage'
import { RestaurantCreatePage, RestaurantManagementPage } from '../pages/admin/RestaurantManagementPage'
import { OutboxPage } from '../pages/admin/OutboxPage'
import { LocalizationPage } from '../pages/admin/LocalizationPage'
import { AnnouncementsPage } from '../pages/admin/AnnouncementsPage'
import { StaffCreatePage, StaffManagementPage } from '../pages/admin/StaffManagementPage'
import { TableCreatePage, TablesManagementPage } from '../pages/admin/TablesManagementPage'
import { AuthPage } from '../pages/auth/AuthPage'
import { ConfirmEmailChangePage } from '../pages/auth/ConfirmEmailChangePage'
import { CampaignEmailUnsubscribePage } from '../pages/auth/CampaignEmailUnsubscribePage'
import { ForgotPasswordPage } from '../pages/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '../pages/auth/ResetPasswordPage'
import { SetPasswordPage } from '../pages/auth/SetPasswordPage'
import { ConfirmationPage } from '../pages/customer/ConfirmationPage'
import { CustomerMobileDownloadPage } from '../pages/customer/CustomerMobileDownloadPage'
import { MenuSelectionPage } from '../pages/customer/MenuSelectionPage'
import { NotificationsPage } from '../pages/customer/NotificationsPage'
import { MyReservationsPage } from '../pages/customer/MyReservationsPage'
import { MyOrdersPage } from '../pages/customer/MyOrdersPage'
import { ProfilePage } from '../pages/customer/ProfilePage'
import { RestaurantCatalogPage } from '../pages/customer/RestaurantCatalogPage'
import { RestaurantCampaignsPage } from '../pages/admin/RestaurantCampaignsPage'
import { RestaurantProfilePage } from '../pages/customer/RestaurantProfilePage'
import { ReservationTimePage } from '../pages/customer/ReservationTimePage'
import { TableSelectionPage } from '../pages/customer/TableSelectionPage'
import { TrackingPage } from '../pages/customer/TrackingPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { KitchenBoardPage } from '../pages/staff/KitchenBoardPage'
import { WaiterDashboardPage } from '../pages/staff/WaiterDashboardPage'
import { WaiterSessionOrdersPage } from '../pages/staff/WaiterSessionOrdersPage'
import { WaiterOrdersPage } from '../pages/staff/WaiterOrdersPage'
import { StitchFramePage } from '../pages/stitch/StitchFramePage'
import { StitchIndexPage } from '../pages/stitch/StitchIndexPage'

const customAdminRoutes = ['restaurants', 'contracts', 'restaurant-groups', 'staff', 'tables', 'categories', 'menu', 'inventory', 'inventory-movements', 'recipes', 'outbox', 'audit-logs', 'reservations', 'orders']
const HolidayAppearancePage = lazy(() => import('../pages/admin/HolidayAppearancePage'))

function RestaurantCatalogEntry() {
  const { user } = useAuth()

  if (isInRole(user, [RoleIds.Waiter, RoleIds.Kitchen])) {
    return <Navigate to={getHomePathForUser(user)} replace />
  }

  return <RestaurantCatalogPage />
}

function CustomerOnly({ children }: { children: ReactNode }) {
  return <RequireAuth allowedRoleIds={[RoleIds.Customer]}>{children}</RequireAuth>
}

function AdminProtected({ moduleKey, children }: { moduleKey: keyof typeof adminModulePermissions; children: ReactNode }) {
  return (
    <RequireAuth>
      <AdminModuleAccessGuard moduleKey={moduleKey}>{children}</AdminModuleAccessGuard>
    </RequireAuth>
  )
}

function AdminDashboardEntry() {
  const { user } = useAuth()

  if (!isInRole(user, AdminRoleIds)) {
    return <Navigate to={getHomePathForUser(user)} replace />
  }

  return <AdminDashboardPage />
}

function AdminModuleAccessGuard({ moduleKey, children }: { moduleKey: keyof typeof adminModulePermissions; children: ReactNode }) {
  const { selectProfileForRestaurant, user } = useAuth()
  const { restaurantId } = useParams()
  const [searchParams] = useSearchParams()
  const scopedRestaurantId = restaurantId || searchParams.get('restaurantId')
  const workspaceScopeTransition = moduleKey === 'orders' && Boolean(scopedRestaurantId && user &&
    canAccessAdminModule(user, 'orders') && user.profiles.some(profile =>
      profile.restaurantId === scopedRestaurantId && profile.roleId === user.roleId && profile.isActive !== false))

  useEffect(() => {
    if (scopedRestaurantId && user?.restaurantId !== scopedRestaurantId) {
      if (moduleKey !== 'orders' || workspaceScopeTransition) selectProfileForRestaurant(scopedRestaurantId)
    }
  }, [moduleKey, scopedRestaurantId, selectProfileForRestaurant, user?.restaurantId, workspaceScopeTransition])

  if (!canAccessAdminModule(user, moduleKey, scopedRestaurantId) && !workspaceScopeTransition) {
    return <Navigate to={getHomePathForUser(user)} replace />
  }

  return <>{children}</>
}

export function AppRouter() {
  useTranslation()
  return (
    <Routes>
      <Route element={<SiteShell />}>
        <Route index element={<RestaurantCatalogEntry />} />
        <Route path="restaurants/:restaurantId" element={<RestaurantProfilePage />} />
        <Route path="restaurants/:restaurantId/reserve" element={<CustomerOnly><ReservationTimePage /></CustomerOnly>} />
        <Route path="restaurants/:restaurantId/tables" element={<CustomerOnly><TableSelectionPage /></CustomerOnly>} />
        <Route path="restaurants/:restaurantId/waiters" element={<Navigate to="../menu" replace />} />
        <Route path="restaurants/:restaurantId/menu" element={<CustomerOnly><MenuSelectionPage /></CustomerOnly>} />
        <Route path="reserve/menu" element={<CustomerOnly><MenuSelectionPage /></CustomerOnly>} />
        <Route path="confirmation" element={<CustomerOnly><ConfirmationPage /></CustomerOnly>} />
        <Route path="mobile-app" element={<CustomerOnly><CustomerMobileDownloadPage /></CustomerOnly>} />
        <Route path="tracking/:token" element={<CustomerOnly><TrackingPage /></CustomerOnly>} />
        <Route
          path="notifications"
          element={
            <RequireAuth>
              <NotificationsPage />
            </RequireAuth>
          }
        />
        <Route
          path="reservations"
          element={
            <CustomerOnly><MyReservationsPage /></CustomerOnly>
          }
        />
        <Route
          path="orders"
          element={
            <CustomerOnly>
              <MyOrdersPage />
            </CustomerOnly>
          }
        />
        <Route
          path="account"
          element={
            <RequireAuth>
              <ProfilePage />
            </RequireAuth>
          }
        />
      </Route>

      <Route element={<AuthShell />}>
        <Route path="confirm-email-change" element={<ConfirmEmailChangePage />} />
        <Route path="campaign-email/unsubscribe" element={<CampaignEmailUnsubscribePage />} />
        <Route path="login" element={<AuthPage mode="login" />} />
        <Route path="register" element={<AuthPage mode="register" />} />
        <Route path="set-password" element={<SetPasswordPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
      </Route>

      <Route
        path="admin"
        element={
          <RequireAuth>
            <AdminShell />
          </RequireAuth>
        }
      >
        <Route index element={<AdminDashboardEntry />} />
        <Route path="appearance/holiday" element={<RequireAuth allowedRoleIds={[RoleIds.PlatformAdmin]}><Suspense fallback={null}><HolidayAppearancePage /></Suspense></RequireAuth>} />
        <Route path="announcements" element={<RequireAuth allowedRoleIds={[RoleIds.PlatformAdmin]}><AnnouncementsPage /></RequireAuth>} />
        <Route path="localization" element={<RequireAuth allowedRoleIds={[RoleIds.PlatformAdmin]}><LocalizationPage /></RequireAuth>} />
        <Route path="contracts">
          <Route index element={<AdminProtected moduleKey="contracts"><ContractListPage /></AdminProtected>} />
          <Route path="new" element={<AdminProtected moduleKey="contracts"><ContractFormPage /></AdminProtected>} />
          <Route path=":contractId/edit" element={<AdminProtected moduleKey="contracts"><ContractFormPage /></AdminProtected>} />
          <Route path=":contractId" element={<AdminProtected moduleKey="contracts"><ContractDetailPage /></AdminProtected>} />
        </Route>
        <Route path="restaurants">
          <Route path=":restaurantId/campaigns" element={<RequireAuth allowedRoleIds={[RoleIds.Manager]} anyPermission={['EditRestaurantInfo']}><RestaurantCampaignsPage /></RequireAuth>} />
          <Route path=":restaurantId/reservation-settings" element={<RequireAuth allowedRoleIds={[RoleIds.Manager]} anyPermission={['EditRestaurantInfo']}><ReservationPreselectionSettingsPage /></RequireAuth>} />
          <Route index element={<AdminProtected moduleKey="restaurants"><RestaurantManagementPage /></AdminProtected>} />
          <Route path="new" element={<AdminProtected moduleKey="restaurants"><RestaurantCreatePage /></AdminProtected>} />
          <Route path=":restaurantId" element={<AdminProtected moduleKey="restaurants"><RestaurantDetailPage /></AdminProtected>} />
          <Route path=":restaurantId/edit" element={<AdminProtected moduleKey="restaurants"><RestaurantEditPage /></AdminProtected>} />
        </Route>
        <Route path="restaurant-groups">
          <Route index element={<AdminProtected moduleKey="restaurant-groups"><RestaurantGroupsPage /></AdminProtected>} />
          <Route path="new" element={<AdminProtected moduleKey="restaurant-groups"><RestaurantGroupCreatePage /></AdminProtected>} />
        </Route>
        <Route path="staff">
          <Route index element={<AdminProtected moduleKey="staff"><StaffManagementPage /></AdminProtected>} />
          <Route path="new" element={<AdminProtected moduleKey="staff"><StaffCreatePage /></AdminProtected>} />
          <Route path=":staffId/edit" element={<AdminProtected moduleKey="staff"><StaffManagementPage mode="edit" /></AdminProtected>} />
        </Route>
        <Route path="tables">
          <Route index element={<AdminProtected moduleKey="tables"><TablesManagementPage /></AdminProtected>} />
          <Route path="new" element={<AdminProtected moduleKey="tables"><TableCreatePage /></AdminProtected>} />
          <Route path=":tableId/edit" element={<AdminProtected moduleKey="tables"><TablesManagementPage mode="edit" /></AdminProtected>} />
        </Route>
        <Route path="categories">
          <Route index element={<AdminProtected moduleKey="categories"><MenuManagementPage mode="categories" /></AdminProtected>} />
          <Route path="new" element={<AdminProtected moduleKey="categories"><CategoryCreatePage /></AdminProtected>} />
          <Route path=":categoryId/edit" element={<AdminProtected moduleKey="categories"><MenuManagementPage mode="edit-category" /></AdminProtected>} />
        </Route>
        <Route path="menu">
          <Route index element={<AdminProtected moduleKey="menu"><MenuManagementPage /></AdminProtected>} />
          <Route path="new" element={<AdminProtected moduleKey="menu"><MenuItemCreatePage /></AdminProtected>} />
          <Route path=":itemId/edit" element={<AdminProtected moduleKey="menu"><MenuManagementPage mode="edit-item" /></AdminProtected>} />
        </Route>
        <Route path="inventory">
          <Route index element={<AdminProtected moduleKey="inventory"><InventoryManagementPage /></AdminProtected>} />
          <Route path="new" element={<AdminProtected moduleKey="inventory"><InventoryCreatePage /></AdminProtected>} />
        </Route>
        <Route path="inventory/movements" element={<AdminProtected moduleKey="inventory-movements"><InventoryMovementsPage /></AdminProtected>} />
        <Route path="inventory/movements/new" element={<AdminProtected moduleKey="inventory-movements"><InventoryMovementCreatePage /></AdminProtected>} />
        <Route path="recipes">
          <Route index element={<AdminProtected moduleKey="recipes"><RecipeManagementPage /></AdminProtected>} />
          <Route path="new" element={<AdminProtected moduleKey="recipes"><RecipeCreatePage /></AdminProtected>} />
        </Route>
        <Route path="outbox" element={<AdminProtected moduleKey="audit-logs"><OutboxPage /></AdminProtected>} />
        <Route path="audit-logs" element={<AdminProtected moduleKey="audit-logs"><AuditLogPage /></AdminProtected>} />
        <Route path="reservations">
          <Route index element={<AdminProtected moduleKey="reservations"><RestaurantReservationsPage /></AdminProtected>} />
          <Route path=":reservationId" element={<AdminProtected moduleKey="reservations"><RestaurantReservationDetailPage /></AdminProtected>} />
        </Route>
        <Route path="orders">
          <Route index element={<AdminProtected moduleKey="orders"><WorkspaceOrdersPage /></AdminProtected>} />
          <Route path=":orderId/refund" element={<RequireAuth allowedRoleIds={[RoleIds.Manager]} anyPermission={['ManagePayments']}><ManagerRefundPage /></RequireAuth>} />
          <Route path=":orderId" element={<AdminProtected moduleKey="orders"><WorkspaceOrdersPage /></AdminProtected>} />
        </Route>
        {adminRouteConfig
          .filter((config) => !customAdminRoutes.includes(config.key))
          .map((config) => (
            <Route key={config.key} path={config.key}>
              <Route index element={<AdminProtected moduleKey={config.key}><AdminModuleListPage moduleKey={config.key} /></AdminProtected>} />
              {config.supportsCreate ? <Route path="new" element={<AdminProtected moduleKey={config.key}><AdminModuleFormPage moduleKey={config.key} mode="create" /></AdminProtected>} /> : null}
              <Route path={`:${config.paramName}`} element={<AdminProtected moduleKey={config.key}><AdminModuleDetailPage moduleKey={config.key} /></AdminProtected>} />
              <Route path={`:${config.paramName}/edit`} element={<AdminProtected moduleKey={config.key}><AdminModuleFormPage moduleKey={config.key} mode="edit" /></AdminProtected>} />
              {config.dangerAction ? (
                <Route
                  path={`:${config.paramName}/${config.dangerAction}`}
                  element={<AdminProtected moduleKey={config.key}><AdminModuleActionPage action={config.dangerAction} moduleKey={config.key} /></AdminProtected>}
                />
              ) : null}
            </Route>
          ))}
      </Route>

      <Route
        path="kitchen"
        element={
          <RequireAuth allowedRoleIds={[RoleIds.Kitchen]}>
            <StaffShell title={i18n.t('ui.app.router.metbex_paneli_164d9c')} variant="kitchen" />
          </RequireAuth>
        }
      >
        <Route index element={<KitchenBoardPage />} />
        <Route path="inventory" element={<InventoryManagementPage />} />
        <Route path="inventory/new" element={<InventoryCreatePage />} />
        <Route path="inventory/movements" element={<InventoryMovementsPage />} />
        <Route path="inventory/movements/new" element={<InventoryMovementCreatePage />} />
        <Route path="recipes">
          <Route index element={<RecipeManagementPage />} />
          <Route path="new" element={<RecipeCreatePage />} />
        </Route>
      </Route>

      <Route
        path="waiter"
        element={
          <RequireAuth allowedRoleIds={[RoleIds.Waiter]}>
            <StaffShell title={i18n.t('ui.app.router.ofisiant_paneli_f22d17')} variant="waiter" />
          </RequireAuth>
        }
      >
        <Route index element={<WaiterDashboardPage />} />
        <Route path="home" element={<WaiterDashboardPage />} />
        <Route path="orders" element={<WaiterOrdersPage />} />
        <Route path="restaurants/:restaurantId/sessions/:sessionId/orders" element={<WaiterSessionOrdersPage />} />
      </Route>

      <Route path="pages" element={<StitchIndexPage />} />
      <Route path="pages/:pageId" element={<StitchFramePage />} />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
