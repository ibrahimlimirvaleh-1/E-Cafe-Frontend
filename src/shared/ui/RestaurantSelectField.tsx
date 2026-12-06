import { ChevronDown, ChevronLeft, ChevronRight, Store } from 'lucide-react'
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Restaurant } from '../../entities/types'
import { useAuth } from '../auth/AuthContext'
import { canAccessRestaurant } from '../auth/authz'
import { restaurantOptionLabel } from './RestaurantContextCard'

type RestaurantSelectFieldProps = {
  remote?: {
    search: string; onSearchChange: (search: string) => void; searchLabel: string
    pageIndex: number; totalPages: number; hasPreviousPage: boolean; hasNextPage: boolean
    onPageChange: (page: number) => void; loading: boolean; loadingLabel: string
    previousLabel: string; nextLabel: string; selectedLabel?: string
    error?: string; onRetry: () => void; retryLabel: string
  }
  disabled?: boolean
  emptyOption?: { label: string; value: string } | null
  error?: string
  label?: string
  onChange: (restaurantId: string) => void
  options?: Array<{ label: string; value: string }>
  placeholder?: string
  required?: boolean
  restaurants?: Restaurant[]
  value: string
}

export function RestaurantSelectField({
  disabled = false,
  emptyOption,
  error,
  label = 'Restoran',
  onChange,
  options,
  placeholder = 'Restoran seçin...',
  required = false,
  restaurants = [],
  remote,
  value,
}: RestaurantSelectFieldProps) {
  const { user } = useAuth()
  const listboxId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  const restaurantOptions = useMemo(
    () =>
      options ??
      restaurants
        .filter((restaurant) => canAccessRestaurant(user, restaurant.id))
        .map((restaurant) => ({
          label: restaurantOptionLabel(restaurant),
          value: restaurant.id,
        })),
    [options, restaurants, user],
  )
  const fallbackOption = emptyOption === undefined ? { label: placeholder, value: '' } : emptyOption
  const selectedOption = restaurantOptions.find((option) => option.value === value)
  const selectedLabel = remote?.selectedLabel || selectedOption?.label || (fallbackOption?.value === value ? fallbackOption.label : '')
  const shouldRenderReadOnly = !remote && !disabled && !fallbackOption && restaurantOptions.length === 1

  useEffect(() => {
    if (!value || disabled || remote) {
      return
    }

    const hasSelectedRestaurant = restaurantOptions.some((option) => option.value === value)
    const hasFallbackValue = fallbackOption?.value === value

    if (!hasSelectedRestaurant && !hasFallbackValue) {
      onChange(fallbackOption?.value ?? '')
    }
  }, [disabled, fallbackOption?.value, onChange, restaurantOptions, value, Boolean(remote)])

  useEffect(() => {
    if (!isOpen) {
      return undefined
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isOpen])

  const selectRestaurant = (restaurantId: string) => {
    onChange(restaurantId)
    setIsOpen(false)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape') {
      setIsOpen(false)
      return
    }

    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setIsOpen((current) => !current)
    }
  }
  useEffect(() => {
    if (isOpen && remote) rootRef.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus()
  }, [isOpen, Boolean(remote)])

  return (
    <div className={`ui-field restaurant-select-field${error ? ' ui-field-invalid' : ''}`} ref={rootRef}>
      <span>{label}</span>
      {shouldRenderReadOnly ? (
        <div className="restaurant-select-readonly" title={selectedLabel || placeholder}>
          <Store size={18} />
          <span>{selectedLabel || placeholder}</span>
        </div>
      ) : (
        <button
          aria-controls={isOpen ? listboxId : undefined}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-invalid={Boolean(error)}
          aria-required={required}
          className="restaurant-select-trigger"
          disabled={disabled}
          onClick={() => setIsOpen((current) => !current)}
          onKeyDown={handleKeyDown}
          title={selectedLabel || placeholder}
          type="button"
        >
          <span>{selectedLabel || placeholder}</span>
          <ChevronDown size={18} />
        </button>
      )}
      {isOpen ? (
        <div className={`restaurant-select-options${remote ? ' restaurant-select-options-remote' : ''}`} id={remote ? undefined : listboxId} role={remote ? undefined : 'listbox'} onKeyDown={event => {
          if (event.key === 'Escape') { event.preventDefault(); setIsOpen(false); rootRef.current?.querySelector<HTMLButtonElement>('.restaurant-select-trigger')?.focus() }
        }}>
          {remote ? <div className="restaurant-select-remote-search"><input type="search" maxLength={100} value={remote.search} aria-label={remote.searchLabel} placeholder={remote.searchLabel} onChange={event => remote.onSearchChange(event.target.value)} /></div> : null}
          <div id={remote ? listboxId : undefined} role={remote ? 'listbox' : undefined} className={remote ? 'restaurant-select-remote-items' : undefined}>
          {fallbackOption ? (
            <button
              aria-selected={fallbackOption.value === value}
              className={fallbackOption.value === value ? 'selected' : undefined}
              onClick={() => selectRestaurant(fallbackOption.value)}
              role="option"
              title={fallbackOption.label}
              type="button"
            >
              {fallbackOption.label}
            </button>
          ) : null}
          {restaurantOptions.map((option) => {
            return (
              <button
                aria-selected={option.value === value}
                className={option.value === value ? 'selected' : undefined}
                key={option.value}
                onClick={() => selectRestaurant(option.value)}
                role="option"
                title={option.label}
                type="button"
              >
                {option.label}
              </button>
            )
          })}
          </div>
          {remote ? <div className="restaurant-select-remote-footer">{remote.error ? <p role="alert">{remote.error}</p> : null}{remote.error ? <button type="button" onClick={remote.onRetry}>{remote.retryLabel}</button> : <><button type="button" aria-label={remote.previousLabel} title={remote.previousLabel} disabled={remote.loading || !remote.hasPreviousPage} onClick={() => remote.onPageChange(Math.max(1, remote.pageIndex - 1))}><ChevronLeft size={16} /></button><span role="status">{remote.loading ? remote.loadingLabel : remote.pageIndex + ' / ' + Math.max(1, remote.totalPages)}</span><button type="button" aria-label={remote.nextLabel} title={remote.nextLabel} disabled={remote.loading || !remote.hasNextPage} onClick={() => remote.onPageChange(remote.pageIndex + 1)}><ChevronRight size={16} /></button></>}</div> : null}
        </div>
      ) : null}
      {error ? <small className="ui-field-error">{error}</small> : null}
    </div>
  )
}
