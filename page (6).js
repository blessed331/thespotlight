'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { Header } from '@/lib/ui';

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '', code: '' });
  const [needCode, setNeedCode] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => { api('me').then((r) => { setNeedCode(r.signupCodeRequired); if (r.host) router.replace('/host'); }).catch(() => {}); }, [router]);

  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api(mode, f); router.push('/host'); }
    catch (x) { setErr(x.message); setBusy(false); }
  }

  return (
    <div className="paper"><main className="wrap" style={{ maxWidth: 480 }}>
      <Header />
      <h1 className="big" style={{ marginBottom: 8 }}>{mode === 'login' ? 'Host sign in' : 'Create host account'}</h1>
      <p className="lede" style={{ marginBottom: 24 }}>{mode === 'login' ? 'Sign in to run games and issue tickets.' : 'Accounts let you create games and keep their results.'}</p>
      <form onSubmit={submit} className="stack">
        {mode === 'signup' && <div><label htmlFor="n">Your name</label><input id="n" value={f.name} onChange={set('name')} autoComplete="name" /></div>}
        <div><label htmlFor="e">Email</label><input id="e" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></div>
        <div><label htmlFor="p">Password</label><input id="p" type="password" value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'signup' ? 'At least 8 characters' : ''} /></div>
        {mode === 'signup' && needCode && <div><label htmlFor="c">Invite code</label><input id="c" value={f.code} onChange={set('code')} /></div>}
        <button className="btn" disabled={busy} style={{ width: '100%' }}>{busy ? 'One moment…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        {err && <p className="err" role="alert">{err}</p>}
      </form>
      <p style={{ marginTop: 22 }} className="muted">{mode === 'login' ? 'New here?' : 'Already have an account?'}{' '}
        <a href="#" onClick={(e) => { e.preventDefault(); setErr(''); setMode(mode === 'login' ? 'signup' : 'login'); }}>{mode === 'login' ? 'Create a host account' : 'Sign in'}</a></p>
    </main></div>
  );
}
