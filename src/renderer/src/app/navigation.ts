export interface NavItem {
  to: string
  label: string
  /** Printed index on the tab, like a binder divider. */
  index: string
  end?: boolean
}

export const MAIN_NAV: { heading: string; items: NavItem[] }[] = [
  { heading: 'Overview', items: [{ to: '/', label: 'Home', index: '01', end: true }] },
  {
    heading: 'Library',
    items: [
      { to: '/notebooks', label: 'Notebooks', index: '02' },
      { to: '/search', label: 'Search', index: '03' },
      { to: '/favorites', label: 'Favorites', index: '04' },
      { to: '/trash', label: 'Trash', index: '05' },
      { to: '/recovery', label: 'Recovery', index: '06' },
      { to: '/backups', label: 'Backups', index: '07' }
    ]
  },
  { heading: 'Create', items: [{ to: '/aesthetics', label: 'Aesthetics', index: '08' }] }
]

export const SETTINGS_NAV: NavItem = { to: '/settings', label: 'Settings', index: '09' }
