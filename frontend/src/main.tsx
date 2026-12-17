import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@fontsource-variable/inter'
import './index.css'
import CalendarPage from './pages/CalendarPage'
import DayPage from './pages/DayPage'
import ApprovalPage from './pages/ApprovalPage'
import ProjectsPage from './pages/ProjectsPage'
import ProjectPage from './pages/ProjectPage'
import NotesPage from './pages/NotesPage'
import SearchPage from './pages/SearchPage'
import StatsPage from './pages/StatsPage'
import BackupPage from './pages/BackupPage'
import GlobalShortcuts from './components/GlobalShortcuts'
import Toaster from './components/Toaster'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: true } },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <GlobalShortcuts />
        <Routes>
          <Route path="/" element={<CalendarPage />} />
          <Route path="/gun/:date" element={<DayPage />} />
          <Route path="/onay" element={<ApprovalPage />} />
          <Route path="/projeler" element={<ProjectsPage />} />
          <Route path="/projeler/:id" element={<ProjectPage />} />
          <Route path="/notlar" element={<NotesPage />} />
          <Route path="/ara" element={<SearchPage />} />
          <Route path="/istatistik" element={<StatsPage />} />
          <Route path="/yedek" element={<BackupPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
