const defaultAdminRequestTimeoutMs = 15_000
const minimumAdminRequestTimeoutMs = 1_000
const maximumAdminRequestTimeoutMs = 120_000
const configuredTimeout = Number(import.meta.env?.VITE_HOLIDAY_ADMIN_REQUEST_TIMEOUT_MS)

export const holidayAdminRequestTimeoutMs = Number.isInteger(configuredTimeout) &&
  configuredTimeout >= minimumAdminRequestTimeoutMs && configuredTimeout <= maximumAdminRequestTimeoutMs
  ? configuredTimeout
  : defaultAdminRequestTimeoutMs
