import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ErrorBox } from '../components/ui'

export default function Login() {
  const { signInWithGoogle, error } = useAuth()
  const [busy, setBusy] = useState(false)
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2 text-lg font-semibold"><span className="grid h-7 w-7 place-items-center rounded bg-blue-600 text-sm text-white">✓</span>Exam Tracker</div>
        <h1 className="h-page">Track what you’ve studied and revised</h1>
        <p className="mt-2 text-sm muted">Sign in to load your syllabus progress, daily plan and revision schedule on any device.</p>
        {error && <div className="mt-4"><ErrorBox title="Sign-in failed">{error}</ErrorBox></div>}
        <button className="btn btn-primary mt-5 w-full py-2" disabled={busy} onClick={async () => { setBusy(true); await signInWithGoogle(); setBusy(false) }}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}Continue with Google
        </button>
      </div>
    </div>
  )
}
