import { Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { SaveProvider } from './context/SaveContext'
import { AppProvider, useApp } from './context/AppContext'
import { StudyProvider, useStudy } from './context/StudyContext'
import { TimerProvider } from './context/TimerContext'
import { isConfigured } from './lib/supabase'
import { ErrorBox, Spinner } from './components/ui'
import AppLayout from './layouts/AppLayout'
import Login from './pages/Login'
import Setup from './pages/Setup'
import Onboarding from './pages/Onboarding'
import Dashboard from './pages/Dashboard'
import Subjects from './pages/Subjects'
import SubjectDetail from './pages/SubjectDetail'
import RevisionCenter from './pages/RevisionCenter'
import Planner from './pages/Planner'
import Analytics from './pages/Analytics'
import SettingsPage from './pages/Settings'

function StudyGate() {
  const { loading, error, refresh } = useStudy()
  if (loading) return <Spinner label="Loading your progress…" />
  if (error) return <div className="mx-auto max-w-lg p-6"><ErrorBox title="Could not load your progress" action={<button className="btn" onClick={() => void refresh()}>Try again</button>}>{error}</ErrorBox></div>
  return (
    <TimerProvider>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="subjects" element={<Subjects />} />
          <Route path="subjects/:subjectId" element={<SubjectDetail />} />
          <Route path="revision" element={<RevisionCenter />} />
          <Route path="planner" element={<Planner />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Dashboard />} />
        </Route>
      </Routes>
    </TimerProvider>
  )
}

function AppGate() {
  const { loading, error, semester, reload } = useApp()
  if (loading) return <Spinner label="Loading…" />
  if (error) return <div className="mx-auto max-w-lg p-6"><ErrorBox title="Could not load the app" action={<button className="btn" onClick={reload}>Try again</button>}>{error}</ErrorBox></div>
  if (!semester) return <Onboarding />
  return <StudyProvider key={semester.id}><StudyGate /></StudyProvider>
}

function AuthGate() {
  const { user, loading } = useAuth()
  if (loading) return <Spinner label="Checking your session…" />
  if (!user) return <Login />
  return <AppProvider key={user.id}><AppGate /></AppProvider>
}

export default function App() {
  if (!isConfigured) return <Setup />
  return <SaveProvider><AuthProvider><AuthGate /></AuthProvider></SaveProvider>
}
