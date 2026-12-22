import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { toast } from './lib/toast'
import { useNewDay, useToday } from './lib/today'
import Reminders from './components/Reminders'
import CommandPalette from './components/CommandPalette'
import '@fontsource-variable/inter'
import './index.css'
import CalendarPage from './pages/CalendarPage'
import DayPage from './pages/DayPage'
import ApprovalPage from './pages/ApprovalPage'
import LaterPage from './pages/LaterPage'
import TagPage from './pages/TagPage'
import TagsPage from './pages/TagsPage'
import TemplatesPage from './pages/TemplatesPage'
import TrashPage from './pages/TrashPage'
import ReviewPage from './pages/ReviewPage'
import ProjectsPage from './pages/ProjectsPage'
import ProjectPage from './pages/ProjectPage'
import NotesPage from './pages/NotesPage'
import NoteListPage from './pages/NoteListPage'
import SearchPage from './pages/SearchPage'
import StatsPage from './pages/StatsPage'
import BackupPage from './pages/BackupPage'
import GlobalShortcuts from './components/GlobalShortcuts'
import Toaster from './components/Toaster'

// A failed change is never silent: unless its caller shows the error itself, a toast says so
// (once, when several changes fail together).
let lastError = { message: '', at: 0 }
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: true } },
  mutationCache: new MutationCache({
    onError: (error, _vars, _ctx, mutation) => {
      if (mutation.meta?.showsOwnError) return
      const message = `Kaydedilemedi: ${error.message}`
      if (message === lastError.message && Date.now() - lastError.at < 2000) return
      lastError = { message, at: Date.now() }
      toast({ message })
    },
  }),
})

/** The pages. Re-rendered as a whole when the day changes, so every "today" on screen is right. */
function App() {
  useNewDay(useToday())
  return (
    <>
      <GlobalShortcuts />
      <Reminders />
      <CommandPalette />
      <Routes>
        <Route path="/" element={<CalendarPage />} />
        <Route path="/gun/:date" element={<DayPage />} />
        <Route path="/onay" element={<ApprovalPage />} />
        <Route path="/sonra" element={<LaterPage />} />
        <Route path="/cop" element={<TrashPage />} />
        <Route path="/etiketler" element={<TagsPage />} />
        <Route path="/etiketler/:tag" element={<TagPage />} />
        <Route path="/sablonlar" element={<TemplatesPage />} />
        <Route path="/haftalik" element={<ReviewPage />} />
        <Route path="/projeler" element={<ProjectsPage />} />
        <Route path="/projeler/:id" element={<ProjectPage />} />
        <Route path="/notlar" element={<NotesPage />} />
        <Route path="/notlar/liste" element={<NoteListPage />} />
        <Route path="/ara" element={<SearchPage />} />
        <Route path="/istatistik" element={<StatsPage />} />
        <Route path="/yedek" element={<BackupPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
