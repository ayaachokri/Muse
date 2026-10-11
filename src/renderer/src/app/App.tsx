import { Navigate, Route, Routes } from 'react-router'
import { AestheticsPage } from '../features/aesthetics/AestheticsPage'
import { FavoritesPage } from '../features/favorites/FavoritesPage'
import { HomePage } from '../features/home/HomePage'
import { NotebooksPage } from '../features/notebooks/NotebooksPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { AppShell } from './AppShell'

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="notebooks" element={<NotebooksPage />} />
        <Route path="favorites" element={<FavoritesPage />} />
        <Route path="aesthetics" element={<AestheticsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
