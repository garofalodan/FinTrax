import type { PropertyType } from '../types/realEstate'

export const PROPERTY_TYPES: { value: PropertyType; label: string }[] = [
  { value: 'single-family', label: 'Single family' },
  { value: 'multi-family', label: 'Multi family' },
  { value: 'condo', label: 'Condo' },
  { value: 'townhouse', label: 'Townhouse' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'land', label: 'Land' },
  { value: 'other', label: 'Other' },
]

export const propertyTypeLabel = (value: PropertyType) =>
  PROPERTY_TYPES.find((t) => t.value === value)?.label ?? value
