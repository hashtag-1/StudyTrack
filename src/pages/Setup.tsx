export default function Setup() {
  return (
    <div className="mx-auto max-w-lg p-6">
      <h1 className="h-page">Supabase is not configured</h1>
      <p className="mt-2 text-sm muted">Copy <code>.env.example</code> to <code>.env.local</code>, fill in <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>, then restart the dev server. The README explains how to create the project, run the migrations and enable Google sign-in.</p>
    </div>
  )
}
