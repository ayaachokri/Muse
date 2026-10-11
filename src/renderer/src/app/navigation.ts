import { Heart, House, Library, Palette, Settings, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

export const MAIN_NAV: { heading: string; items: NavItem[] }[] = [
  { heading: 'Overview', items: [{ to: '/', label: 'Home', icon: House, end: true }] },
  {
    heading: 'Library',
    items: [
      { to: '/notebooks', label: 'Notebooks', icon: Library },
      { to: '/favorites', label: 'Favorites', icon: Heart }
    ]
  },
  { heading: 'Create', items: [{ to: '/aesthetics', label: 'Aesthetics', icon: Palette }] }
]

export const SETTINGS_NAV: NavItem = { to: '/settings', label: 'Settings', icon: Settings }
