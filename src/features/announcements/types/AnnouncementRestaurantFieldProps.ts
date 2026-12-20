export type AnnouncementRestaurantFieldProps = {
  value: number | null
  label?: string
  disabled: boolean
  current: () => boolean
  onChange: (id: number | null) => void
  onValidityChange: (valid: boolean) => void
}
