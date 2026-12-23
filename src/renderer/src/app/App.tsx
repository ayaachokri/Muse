import { createHashRouter, Navigate, RouterProvider } from 'react-router'
import { AestheticsPage } from '../features/aesthetics/AestheticsPage'
import { EditorPage } from '../features/editor/EditorPage'
import { FavoritesPage } from '../features/favorites/FavoritesPage'
import { HomePage } from '../features/home/HomePage'
import { NotebooksPage } from '../features/notebooks/NotebooksPage'
import { SearchPage } from '../features/search/SearchPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { BackupsPage } from '../features/backups/BackupsPage'
import { RecoveryPage } from '../features/recovery/RecoveryPage'
import { TrashPage } from '../features/trash/TrashPage'
import { AppShell } from './AppShell'
import { ErrorScreen } from './ErrorScreen'

// A "data router" (rather than <HashRouter>) is what lets the editor pause a navigation
// to save an open page first (useBlocker). The routes themselves are unchanged.
const router = createHashRouter([
  {
    element: <AppShell />,
    errorElement: <ErrorScreen />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'notebooks', element: <NotebooksPage /> },
      { path: 'notebooks/:noteId', element: <EditorPage /> },
      { path: 'favorites', element: <FavoritesPage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'trash', element: <TrashPage /> },
      { path: 'recovery', element: <RecoveryPage /> },
      { path: 'backups', element: <BackupsPage /> },
      { path: 'aesthetics', element: <AestheticsPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/" replace /> }
    ]
  }
])

export function App() {
  return <RouterProvider router={router} />
}
