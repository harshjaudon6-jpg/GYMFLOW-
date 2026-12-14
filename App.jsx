import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { Dumbbell, Users, CalendarCheck, IndianRupee, LogOut, Plus, RefreshCw } from 'lucide-react'

export default function App() {
  const [session, setSession] = useState(null)
  const [mode, setMode] = useState('login')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [gym, setGym] = useState(null)
  const [stats, setStats] = useState({ members: 0, today: 0, revenue: 0, expiring: 0 })
  const [form, setForm] = useState({ gym: '', email: '', password: '' })

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => { if (session) loadDashboard() }, [session])

  async function loadDashboard() {
    setNotice('')
    const { data: gymData, error: gymError } = await supabase.from('gyms').select('*').single()
    if (gymError) { setNotice(gymError.message); return }
    setGym(gymData)
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
    const inSeven = new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
    const [members, attendance, payments, expiring] = await Promise.all([
      supabase.from('members').select('id', { count: 'exact', head: true }),
      supabase.from('attendance').select('id', { count: 'exact', head: true }).eq('attendance_date', today),
      supabase.from('payments').select('amount').gte('paid_at', new Date(new Date().setHours(0,0,0,0)).toISOString()),
      supabase.from('members').select('id', { count: 'exact', head: true }).gte('expiry_date', today).lte('expiry_date', inSeven)
    ])
    setStats({
      members: members.count || 0,
      today: attendance.count || 0,
      revenue: (payments.data || []).reduce((sum, p) => sum + Number(p.amount || 0), 0),
      expiring: expiring.count || 0
    })
  }

  async function submit(e) {
    e.preventDefault(); setBusy(true); setNotice('')
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: form.email.trim(), password: form.password,
          options: {
            data: { gym_name: form.gym.trim() || 'My Gym' },
            emailRedirectTo: `${window.location.origin}/`
          }
        })
        if (error) throw error
        setNotice(data.session ? 'Account created. Your gym workspace is ready.' : 'Check your email and confirm your account before logging in.')
        setMode('login')
      } else if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(form.email.trim(), { redirectTo: window.location.origin })
        if (error) throw error
        setNotice('Password reset link sent. Check your email.')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password })
        if (error) throw error
      }
    } catch (err) { setNotice(err.message || 'Something went wrong.') }
    finally { setBusy(false) }
  }

  async function logout() { await supabase.auth.signOut(); setGym(null) }

  if (!session) return <main className="auth-shell">
    <section className="brand-panel">
      <div className="brand"><span className="brand-icon"><Dumbbell size={22}/></span> GYMFLOW</div>
      <div className="brand-copy"><p className="eyebrow">GYM MANAGEMENT, SIMPLIFIED</p><h1>Run your gym.<br/><em>Not the paperwork.</em></h1><p className="muted">Members, attendance and payments in one clean workspace.</p></div>
      <p className="tiny">BUILT FOR INDEPENDENT GYMS</p>
    </section>
    <section className="form-panel">
      <form className="auth-card" onSubmit={submit}>
        <p className="eyebrow">{mode === 'signup' ? 'GET STARTED' : mode === 'reset' ? 'ACCOUNT RECOVERY' : 'WELCOME BACK'}</p>
        <h2>{mode === 'signup' ? 'Create your account' : mode === 'reset' ? 'Reset password' : 'Owner sign in'}</h2>
        <p className="muted">{mode === 'signup' ? 'Set up your gym workspace in a minute.' : 'Use your gym owner email to continue.'}</p>
        {mode === 'signup' && <label>Gym name<input required value={form.gym} onChange={e=>setForm({...form,gym:e.target.value})} placeholder="e.g. Iron House Fitness"/></label>}
        <label>Email address<input required type="email" autoComplete="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="you@example.com"/></label>
        {mode !== 'reset' && <label>Password<input required minLength="8" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={form.password} onChange={e=>setForm({...form,password:e.target.value})} placeholder="At least 8 characters"/></label>}
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create gym account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}</button>
        {notice && <p className="notice" role="status">{notice}</p>}
        <div className="auth-links">
          {mode === 'login' && <><button type="button" onClick={()=>{setMode('signup');setNotice('')}}>Create an account</button><button type="button" onClick={()=>{setMode('reset');setNotice('')}}>Forgot password?</button></>}
          {mode !== 'login' && <button type="button" onClick={()=>{setMode('login');setNotice('')}}>Back to sign in</button>}
        </div>
        <p className="tiny center">By continuing, you agree to use GymFlow responsibly.</p>
      </form>
    </section>
  </main>

  return <main className="app-shell">
    <header className="topbar"><div className="brand"><span className="brand-icon"><Dumbbell size={20}/></span> GYMFLOW</div><div className="top-actions"><span className="gym-name">{gym?.name || 'Your gym'}</span><button className="icon-button" onClick={loadDashboard} title="Refresh"><RefreshCw size={17}/></button><button className="icon-button" onClick={logout} title="Sign out"><LogOut size={17}/></button></div></header>
    <section className="welcome"><p className="eyebrow">OWNER OVERVIEW</p><h1>Good to see you.</h1><p className="muted">Here’s how your gym is doing today.</p></section>
    {notice && <p className="notice">{notice}</p>}
    <section className="stats-grid">
      <Stat icon={<Users/>} label="Total members" value={stats.members}/>
      <Stat icon={<CalendarCheck/>} label="Today's check-ins" value={stats.today}/>
      <Stat icon={<IndianRupee/>} label="Today's collections" value={`₹${stats.revenue.toLocaleString('en-IN')}`}/>
      <Stat icon={<CalendarCheck/>} label="Expiring in 7 days" value={stats.expiring}/>
    </section>
    <section className="next-card"><div><p className="eyebrow">NEXT UP</p><h2>Your workspace is connected.</h2><p className="muted">The next build step is the member directory, attendance check-in and payment recording screens.</p></div><span className="status-dot">● Backend connected</span></section>
    <p className="tiny footer">GYMFLOW · PRIVATE OWNER WORKSPACE</p>
  </main>
}

function Stat({icon,label,value}) { return <article className="stat-card"><div className="stat-top"><span className="stat-icon">{icon}</span><span className="tiny">LIVE</span></div><p className="muted">{label}</p><strong>{value}</strong></article> }