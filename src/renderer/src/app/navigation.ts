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
      { to: '/favorites', label: 'Favorites', index: '03' },
      { to: '/trash', label: 'Trash', index: '04' }
    ]
  },
  { heading: 'Create', items: [{ to: '/aesthetics', label: 'Aesthetics', index: '05' }] }
]

export const SETTINGS_NAV: NavItem = { to: '/settings', label: 'Settings', index: '06' }
