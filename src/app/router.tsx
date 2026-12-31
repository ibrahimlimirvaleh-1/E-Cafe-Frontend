import { i18n } from '../shared/i18n/i18n'
import { Suspense, useEffect } from 'react'
import { lazyRoute } from '../shared/routing/lazyRoute'
import { useTranslation } from 'react-i18next'
import { Navigate, Route, Routes, useParams, useSearchParams } from 'react-router-dom'
import type { ReactNode } from 'react'
import { RequireAuth } from '../shared/auth/RequireAuth'
import { ReviewAccessGuard } from '../features/restaurantReviews/ReviewAccessGuard'
import { useAuth } from '../shared/auth/AuthContext'
import { AdminRoleIds, RoleIds, getHomePathForUser, isInRole } from '../shared/auth/authz'
import { adminRouteConfig } from '../shared/config/adminRoutes'
import { adminModulePermissions, canAccessAdminModule } from '../shared/config/adminPermissions'
import { AdminShell } from '../shared/layout/AdminShell'
import { AuthShell } from '../shared/layout/AuthShell'
import { SiteShell } from '../shared/layout/SiteShell'

import { StaffShell } from '../shared/layout/StaffShell'
import { publicPackagesPath, restaurantSalesPath } from '../features/packageCatalog/packageCatalog'

const AuthPage = lazyRoute(() => import('../pages/auth/AuthPage').then(module => ({ default: module.AuthPage })))
const ConfirmEmailChangePage = lazyRoute(() => import('../pages/auth/ConfirmEmailChangePage').then(module => ({ default: module.ConfirmEmailChangePage })))
const CampaignEmailUnsubscribePage = lazyRoute(() => import('../pages/auth/CampaignEmailUnsubscribePage').then(module => ({ default: module.CampaignEmailUnsubscribePage })))
const ForgotPasswordPage = lazyRoute(() => import('../pages/auth/ForgotPasswordPage').then(module => ({ default: module.ForgotPasswordPage })))
const ResetPasswordPage = lazyRoute(() => import('../pages/auth/ResetPasswordPage').then(module => ({ default: module.ResetPasswordPage })))
const SetPasswordPage = lazyRoute(() => import('../pages/auth/SetPasswordPage').then(module => ({ default: module.SetPasswordPage })))
const RestaurantCatalogPage = lazyRoute(() => import('../pages/customer/RestaurantCatalogPage').then(module => ({ default: module.RestaurantCatalogPage })))
const PublicPackagesPage = lazyRoute(() => import('../pages/customer/PublicPackagesPage').then(module => ({ default: module.PublicPackagesPage })))
const RestaurantSalesPage = lazyRoute(() => import('../pages/customer/RestaurantSalesPage').then(module => ({ default: module.RestaurantSalesPage })))
const NotFoundPage = lazyRoute(() => import('../pages/NotFoundPage').then(module => ({ default: module.NotFoundPage })))

const AdminDashboardPage = lazyRoute(() => import('../pages/admin/AdminDashboardPage').then(module => ({ default: module.AdminDashboardPage })))
const AdminModuleActionPage = lazyRoute(() => import('../pages/admin/AdminModuleActionPage').then(module => ({ default: module.AdminModuleActionPage })))
const AdminModuleDetailPage = lazyRoute(() => import('../pages/admin/AdminModuleDetailPage').then(module => ({ default: module.AdminModuleDetailPage })))
const AdminModuleFormPage = lazyRoute(() => import('../pages/admin/AdminModuleFormPage').then(module => ({ default: module.AdminModuleFormPage })))
const AdminModuleListPage = lazyRoute(() => import('../pages/admin/AdminModuleListPage').then(module => ({ default: module.AdminModuleListPage })))
const AuditLogPage = lazyRoute(() => import('../pages/admin/AuditLogPage').then(module => ({ default: module.AuditLogPage })))
const WorkspaceOrdersPage = lazyRoute(() => import('../pages/admin/WorkspaceOrdersPage').then(module => ({ default: module.WorkspaceOrdersPage })))
const ManagerRefundPage = lazyRoute(() => import('../pages/admin/ManagerRefundPage').then(module => ({ default: module.ManagerRefundPage })))
const ContractDetailPage = lazyRoute(() => import('../pages/admin/contracts/ContractDetailPage').then(module => ({ default: module.ContractDetailPage })))
const ContractFormPage = lazyRoute(() => import('../pages/admin/contracts/ContractFormPage').then(module => ({ default: module.ContractFormPage })))
const ContractListPage = lazyRoute(() => import('../pages/admin/contracts/ContractListPage').then(module => ({ default: module.ContractListPage })))
const PackageCatalogPage = lazyRoute(() => import('../pages/admin/PackageCatalogPage').then(module => ({ default: module.PackageCatalogPage })))
const InventoryCreatePage = lazyRoute(() => import('../pages/admin/InventoryManagementPage').then(module => ({ default: module.InventoryCreatePage })))
const InventoryManagementPage = lazyRoute(() => import('../pages/admin/InventoryManagementPage').then(module => ({ default: module.InventoryManagementPage })))
const InventoryMovementCreatePage = lazyRoute(() => import('../pages/admin/InventoryManagementPage').then(module => ({ default: module.InventoryMovementCreatePage })))
const InventoryMovementsPage = lazyRoute(() => import('../pages/admin/InventoryManagementPage').then(module => ({ default: module.InventoryMovementsPage })))
const RecipeCreatePage = lazyRoute(() => import('../pages/admin/InventoryManagementPage').then(module => ({ default: module.RecipeCreatePage })))
const RecipeManagementPage = lazyRoute(() => import('../pages/admin/InventoryManagementPage').then(module => ({ default: module.RecipeManagementPage })))
const CategoryCreatePage = lazyRoute(() => import('../pages/admin/MenuManagementPage').then(module => ({ default: module.CategoryCreatePage })))
const MenuItemCreatePage = lazyRoute(() => import('../pages/admin/MenuManagementPage').then(module => ({ default: module.MenuItemCreatePage })))
const MenuManagementPage = lazyRoute(() => import('../pages/admin/MenuManagementPage').then(module => ({ default: module.MenuManagementPage })))
const RestaurantGroupCreatePage = lazyRoute(() => import('../pages/admin/RestaurantGroupsPage').then(module => ({ default: module.RestaurantGroupCreatePage })))
const RestaurantGroupsPage = lazyRoute(() => import('../pages/admin/RestaurantGroupsPage').then(module => ({ default: module.RestaurantGroupsPage })))
const RestaurantDetailPage = lazyRoute(() => import('../pages/admin/RestaurantDetailPage').then(module => ({ default: module.RestaurantDetailPage })))
const ReservationPreselectionSettingsPage = lazyRoute(() => import('../pages/admin/ReservationPreselectionSettingsPage').then(module => ({ default: module.ReservationPreselectionSettingsPage })))
const RestaurantReservationDetailPage = lazyRoute(() => import('../pages/admin/RestaurantReservationDetailPage').then(module => ({ default: module.RestaurantReservationDetailPage })))
const RestaurantReservationsPage = lazyRoute(() => import('../pages/admin/RestaurantReservationsPage').then(module => ({ default: module.RestaurantReservationsPage })))
const RestaurantEditPage = lazyRoute(() => import('../pages/admin/RestaurantEditPage').then(module => ({ default: module.RestaurantEditPage })))
const RestaurantCreatePage = lazyRoute(() => import('../pages/admin/RestaurantManagementPage').then(module => ({ default: module.RestaurantCreatePage })))
const RestaurantManagementPage = lazyRoute(() => import('../pages/admin/RestaurantManagementPage').then(module => ({ default: module.RestaurantManagementPage })))
const OutboxPage = lazyRoute(() => import('../pages/admin/OutboxPage').then(module => ({ default: module.OutboxPage })))
const LocalizationPage = lazyRoute(() => import('../pages/admin/LocalizationPage').then(module => ({ default: module.LocalizationPage })))
const AnnouncementsPage = lazyRoute(() => import('../pages/admin/AnnouncementsPage').then(module => ({ default: module.AnnouncementsPage })))
const StaffCreatePage = lazyRoute(() => import('../pages/admin/StaffManagementPage').then(module => ({ default: module.StaffCreatePage })))
const StaffManagementPage = lazyRoute(() => import('../pages/admin/StaffManagementPage').then(module => ({ default: module.StaffManagementPage })))
const TableCreatePage = lazyRoute(() => import('../pages/admin/TablesManagementPage').then(module => ({ default: module.TableCreatePage })))
const TablesManagementPage = lazyRoute(() => import('../pages/admin/TablesManagementPage').then(module => ({ default: module.TablesManagementPage })))
const ConfirmationPage = lazyRoute(() => import('../pages/customer/ConfirmationPage').then(module => ({ default: module.ConfirmationPage })))
const CustomerMobileDownloadPage = lazyRoute(() => import('../pages/customer/CustomerMobileDownloadPage').then(module => ({ default: module.CustomerMobileDownloadPage })))
const MenuSelectionPage = lazyRoute(() => import('../pages/customer/MenuSelectionPage').then(module => ({ default: module.MenuSelectionPage })))
const NotificationsPage = lazyRoute(() => import('../pages/customer/NotificationsPage').then(module => ({ default: module.NotificationsPage })))
const CustomerRequestsPage = lazyRoute(() => import('../pages/customer/CustomerRequestsPage'))
const StaffFeedbackPage = lazyRoute(() => import('../pages/admin/StaffFeedbackPage'))
const MyReservationsPage = lazyRoute(() => import('../pages/customer/MyReservationsPage').then(module => ({ default: module.MyReservationsPage })))
const MyOrdersPage = lazyRoute(() => import('../pages/customer/MyOrdersPage').then(module => ({ default: module.MyOrdersPage })))
const ProfilePage = lazyRoute(() => import('../pages/customer/ProfilePage').then(module => ({ default: module.ProfilePage })))
const RestaurantCampaignsPage = lazyRoute(() => import('../pages/admin/RestaurantCampaignsPage').then(module => ({ default: module.RestaurantCampaignsPage })))
const RestaurantReviewsManagementPage = lazyRoute(() => import('../pages/admin/RestaurantReviewsManagementPage').then(module => ({ default: module.RestaurantReviewsManagementPage })))
const RestaurantReviewModerationPage = lazyRoute(() => import('../pages/admin/RestaurantReviewModerationPage').then(module => ({ default: module.RestaurantReviewModerationPage })))
const VisitReviewWorkspace = lazyRoute(() => import('../features/visitReviews/VisitReviewWorkspace').then(module => ({ default: module.VisitReviewWorkspace })))
const RestaurantProfilePage = lazyRoute(() => import('../pages/customer/RestaurantProfilePage').then(module => ({ default: module.RestaurantProfilePage })))
const ReservationTimePage = lazyRoute(() => import('../pages/customer/ReservationTimePage').then(module => ({ default: module.ReservationTimePage })))
const TableSelectionPage = lazyRoute(() => import('../pages/customer/TableSelectionPage').then(module => ({ default: module.TableSelectionPage })))
const TrackingPage = lazyRoute(() => import('../pages/customer/TrackingPage').then(module => ({ default: module.TrackingPage })))
const KitchenBoardPage = lazyRoute(() => import('../pages/staff/KitchenBoardPage').then(module => ({ default: module.KitchenBoardPage })))
const WaiterDashboardPage = lazyRoute(() => import('../pages/staff/WaiterDashboardPage').then(module => ({ default: module.WaiterDashboardPage })))
const WaiterSessionOrdersPage = lazyRoute(() => import('../pages/staff/WaiterSessionOrdersPage').then(module => ({ default: module.WaiterSessionOrdersPage })))
const WaiterOrdersPage = lazyRoute(() => import('../pages/staff/WaiterOrdersPage').then(module => ({ default: module.WaiterOrdersPage })))
const StitchFramePage = lazyRoute(() => import('../pages/stitch/StitchFramePage').then(module => ({ default: module.StitchFramePage })))
const StitchIndexPage = lazyRoute(() => import('../pages/stitch/StitchIndexPage').then(module => ({ default: module.StitchIndexPage })))

const customAdminRoutes = ['restaurants', 'contracts', 'restaurant-groups', 'staff', 'tables', 'categories', 'menu', 'inventory', 'inventory-movements', 'recipes', 'outbox', 'audit-logs', 'reservations', 'orders']
const HolidayAppearancePage = lazyRoute(() => import('../pages/admin/HolidayAppearancePage'))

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
        <Route path={restaurantSalesPath} element={<RestaurantSalesPage />} />
        <Route path={publicPackagesPath} element={<PublicPackagesPage />} />
        <Route path="restaurants/:restaurantId" element={<RestaurantProfilePage />} />
        <Route path="restaurants/:restaurantId/reserve" element={<CustomerOnly><ReservationTimePage /></CustomerOnly>} />
        <Route path="restaurants/:restaurantId/tables" element={<CustomerOnly><TableSelectionPage /></CustomerOnly>} />
        <Route path="restaurants/:restaurantId/waiters" element={<Navigate to="../menu" replace />} />
        <Route path="restaurants/:restaurantId/menu" element={<CustomerOnly><MenuSelectionPage /></CustomerOnly>} />
        <Route path="reserve/menu" element={<CustomerOnly><MenuSelectionPage /></CustomerOnly>} />
        <Route path="confirmation" element={<CustomerOnly><ConfirmationPage /></CustomerOnly>} />
        <Route path="mobile-app" element={<CustomerOnly><CustomerMobileDownloadPage /></CustomerOnly>} />
        <Route path="requests" element={<CustomerOnly><CustomerRequestsPage /></CustomerOnly>} />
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
        <Route path="customer-requests" element={<RequireAuth allowedRoleIds={[RoleIds.Manager]}><StaffFeedbackPage audience="manager" /></RequireAuth>} />
        <Route path="support-requests" element={<RequireAuth allowedRoleIds={[RoleIds.PlatformAdmin]}><StaffFeedbackPage audience="support" /></RequireAuth>} />
        <Route path="restaurant-requests" element={<RequireAuth allowedRoleIds={[RoleIds.PlatformAdmin]}><StaffFeedbackPage audience="oversight" /></RequireAuth>} />
        <Route path="restaurant-reviews" element={<ReviewAccessGuard mode="admin"><RestaurantReviewModerationPage /></ReviewAccessGuard>} />
        <Route path="visit-reviews" element={<ReviewAccessGuard mode="admin"><VisitReviewWorkspace mode="admin" /></ReviewAccessGuard>} />
        <Route path="appearance/holiday" element={<RequireAuth allowedRoleIds={[RoleIds.PlatformAdmin]}><Suspense fallback={null}><HolidayAppearancePage /></Suspense></RequireAuth>} />
        <Route path="announcements" element={<RequireAuth allowedRoleIds={[RoleIds.PlatformAdmin]}><AnnouncementsPage /></RequireAuth>} />
        <Route path="localization" element={<RequireAuth allowedRoleIds={[RoleIds.PlatformAdmin]}><LocalizationPage /></RequireAuth>} />
        <Route path="packages">
          <Route index element={<RequireAuth allowedRoleIds={[RoleIds.PlatformAdmin]}><PackageCatalogPage /></RequireAuth>} />
          <Route path="new" element={<RequireAuth allowedRoleIds={[RoleIds.PlatformAdmin]}><PackageCatalogPage create /></RequireAuth>} />
          <Route path=":packageId" element={<RequireAuth allowedRoleIds={[RoleIds.PlatformAdmin]}><PackageCatalogPage /></RequireAuth>} />
        </Route>
        <Route path="contracts">
          <Route index element={<AdminProtected moduleKey="contracts"><ContractListPage /></AdminProtected>} />
          <Route path="new" element={<AdminProtected moduleKey="contracts"><ContractFormPage /></AdminProtected>} />
          <Route path=":contractId/edit" element={<AdminProtected moduleKey="contracts"><ContractFormPage /></AdminProtected>} />
          <Route path=":contractId" element={<AdminProtected moduleKey="contracts"><ContractDetailPage /></AdminProtected>} />
        </Route>
        <Route path="restaurants">
          <Route path=":restaurantId/reviews" element={<ReviewAccessGuard mode="manager"><RestaurantReviewsManagementPage /></ReviewAccessGuard>} />
          <Route path=":restaurantId/visit-reviews" element={<ReviewAccessGuard mode="manager"><VisitReviewWorkspace mode="manager" /></ReviewAccessGuard>} />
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
