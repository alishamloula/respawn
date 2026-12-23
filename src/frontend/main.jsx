import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Link, NavLink, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { Crosshair, ArrowUpRight, Gamepad2, Home, LogOut, UserRound, Eye, EyeOff, Users, Compass } from 'lucide-react';
import './style.css';

import { request } from './api.js';
import { Avatar } from './avatar.jsx';
import { ThemeToggle, initialTheme, applyTheme } from './theme.jsx';
import { EditProfile } from './profile-editor.jsx';
import { Discovery } from './discovery.jsx';
import { NotificationsLink, NotificationsPage, useUnreadNotifications } from './notifications.jsx';
import { Feed, ReviewDetails, ReviewEditor } from './reviews.jsx';
import { PlayerDirectory, PlayerProfile } from './players.jsx';

const api = (endpoint, options) => request('/auth' + endpoint, options);

function Brand() {
  return <Link className="brand" to="/"><span className="brand-mark"><Crosshair size={27}/></span>respawn<span>.</span></Link>;
}

function AuthFrame({ theme, onTheme, children }) {
  return <main className="auth-layout">
    <section className="auth-story">
      <Brand/>
      <div className="story-content">
        <div className="orbit"><div className="orbit-inner"><Gamepad2 size={100} strokeWidth={1.15}/></div></div>
        <h1>Good games.<br/>Better company.</h1>
        <p>Share what you play, discover your next favourite, and find your people.</p>
      </div>
      <div className="story-footer"><span>THE GAMING COMMUNITY</span><ArrowUpRight size={18}/></div>
    </section>
    <section className="auth-area">
      <div className="auth-topbar"><div className="mobile-brand"><Brand/></div><ThemeToggle theme={theme} onChange={onTheme}/></div>
      <div className="auth-card">
        {children}
      </div>
    </section>
  </main>;
}

function AuthPage({ register, onLogin, theme, onTheme }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await api(register ? '/register' : '/login', { method: 'POST', body: JSON.stringify(data) });
      onLogin(result.user);
      navigate('/', { replace: true });
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <AuthFrame theme={theme} onTheme={onTheme}>
        <div className="eyebrow">{register ? 'PLAYER ONE' : 'YOUR NEXT SESSION'}</div>
        <h2>{register ? 'Create your account' : 'Welcome back.'}</h2>
        <p>{register ? 'Join the Respawn community.' : 'Sign in and get back to the game.'}</p>
        <form onSubmit={submit}>
          {register && <>
            <label>Display name<input name="name" placeholder="Your name" required maxLength={60} autoComplete="name"/></label>
            <label>Username<input name="username" placeholder="Choose a username" required minLength={3} maxLength={20} pattern="[a-zA-Z0-9_]+" autoComplete="username"/></label>
          </>}
          <label>{register ? 'Email address' : 'Email or username'}
            <input name={register ? 'email' : 'identity'} type={register ? 'email' : 'text'} placeholder={register ? 'you@example.com' : 'Enter email or username'} required autoComplete={register ? 'email' : 'username'}/>
          </label>
          <label>Password<div className="password-field"><input name="password" type={show ? 'text' : 'password'} required minLength={register ? 8 : undefined} placeholder={register ? 'At least 8 characters' : 'Enter your password'} autoComplete={register ? 'new-password' : 'current-password'}/><button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></label>
          {!register && <Link className="forgot-link" to="/forgot-password">Forgot password?</Link>}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <ArrowUpRight size={18}/></button>
        </form>
        <p className="switch">{register ? 'Already a player?' : 'New to Respawn?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></p>
  </AuthFrame>;
}

function RecoveryPage({ reset = false, theme, onTheme, onReset }) {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const validToken = /^[a-f0-9]{64}$/.test(token);

  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (reset && data.password !== data.confirmPassword) {
      setError('Your passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const body = reset ? { token, password: data.password } : { email: data.email };
      const result = await api(reset ? '/reset-password' : '/forgot-password', { method: 'POST', body: JSON.stringify(body) });
      setMessage(result.message);
      if (reset) onReset();
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  return <AuthFrame theme={theme} onTheme={onTheme}>
    <div className="eyebrow">ACCOUNT RECOVERY</div>
    <h2>{reset ? 'Choose a new password' : 'Forgot your password?'}</h2>
    <p>{reset ? 'Create a new password for your Respawn account.' : "Enter your email and we'll send you a reset link."}</p>
    {message ? <div className="recovery-success" role="status">{message}</div> : reset && !validToken ? <p className="error" role="alert">This reset link is invalid. Request a new one.</p> :
      <form onSubmit={submit}>
        {reset ? <>
          <label>New password<input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="At least 8 characters"/></label>
          <label>Confirm password<input name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" placeholder="Re-enter your password"/></label>
        </> : <label>Email address<input name="email" type="email" required autoComplete="email" placeholder="you@example.com"/></label>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : reset ? 'Reset password' : 'Send reset link'} <ArrowUpRight size={18}/></button>
      </form>}
    <p className="switch"><Link to="/login">Back to sign in</Link>{reset && !message && <> · <Link to="/forgot-password">Request a new link</Link></>}</p>
  </AuthFrame>;
}
function Dashboard({ user, onLogout, children, unread, theme, onTheme }) {
  const [error, setError] = useState('');
  async function logout() {
    try { await api('/logout', { method: 'POST' }); onLogout(); }
    catch (error) { setError(error.message); }
  }
  return <div className="dashboard">
    <aside className="sidebar">
      <Brand/>
      <nav aria-label="Main navigation">
        <NavLink to="/" end><Home size={21}/><span>Home</span></NavLink>
        <NavLink to="/explore"><Compass size={21}/><span>Explore</span></NavLink>
        <NavLink to="/players"><Users size={21}/><span>Players</span></NavLink>
        <NotificationsLink count={unread}/>
        <NavLink to="/profile"><UserRound size={21}/><span>Profile</span></NavLink>
      </nav>
      <button className="logout desktop-logout" onClick={logout}><LogOut size={20}/><span>Sign out</span></button>
    </aside>
    <div className="dashboard-workspace">
      <header className="dashboard-topbar">
        <div className="mobile-header-brand"><Brand/></div>
        <div className="topbar-actions">
          <ThemeToggle theme={theme} onChange={onTheme}/>
          <Link className="topbar-account" to="/profile" aria-label="Your profile"><Avatar player={user}/><span><strong>{user.name}</strong><small>@{user.username}</small></span></Link>
          <button className="mobile-logout" onClick={logout} aria-label="Sign out"><LogOut size={20}/></button>
        </div>
      </header>
      <main className="dashboard-content">{children}{error && <p className="error" role="alert">{error}</p>}</main>
    </div>
  </div>;
}
function App() {
  const [user, setUser] = useState(null);
  const [theme, setTheme] = useState(initialTheme);
  useEffect(() => { applyTheme(theme); }, [theme]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api('/me').then(result => setUser(result.user)).catch(() => {}).finally(() => setLoading(false));
  }, []);
  const { count: unread, refresh: refreshCount } = useUnreadNotifications(user?.id);
  if (loading) return <div className="loading"><Crosshair size={36}/> Loading Respawn…</div>;
  const protectedPage = children => user ? <Dashboard user={user} onLogout={() => setUser(null)} unread={unread} theme={theme} onTheme={setTheme}>{children}</Dashboard> : <Navigate to="/login" replace/>;
  return <Routes>
    <Route path="/login" element={user ? <Navigate to="/" replace/> : <AuthPage key="login" onLogin={setUser} theme={theme} onTheme={setTheme}/>}/>
    <Route path="/forgot-password" element={user ? <Navigate to="/" replace/> : <RecoveryPage key="forgot" theme={theme} onTheme={setTheme}/>}/>
    <Route path="/reset-password" element={<RecoveryPage key="reset" reset theme={theme} onTheme={setTheme} onReset={() => setUser(null)}/>}/>
    <Route path="/register" element={user ? <Navigate to="/" replace/> : <AuthPage key="register" register onLogin={setUser} theme={theme} onTheme={setTheme}/>}/>
    <Route path="/" element={protectedPage(<Feed key="community" user={user}/>)}/>
    <Route path="/explore" element={protectedPage(<Discovery user={user}/>)}/>
    <Route path="/notifications" element={protectedPage(<NotificationsPage unread={unread} refreshCount={refreshCount}/>)}/>
    <Route path="/following" element={protectedPage(<Feed key="following" user={user} following/>)}/>
    <Route path="/profile" element={protectedPage(<PlayerProfile user={user}/>)}/>
    <Route path="/profile/edit" element={protectedPage(<EditProfile user={user} onUpdate={setUser}/>)}/>
    <Route path="/players" element={protectedPage(<PlayerDirectory/>)}/>
    <Route path="/players/:id" element={protectedPage(<PlayerProfile user={user}/>)}/>
    <Route path="/reviews/new" element={protectedPage(<ReviewEditor key="new" user={user}/>)}/>
    <Route path="/reviews/:id" element={protectedPage(<ReviewDetails user={user}/>)}/>
    <Route path="/reviews/:id/edit" element={protectedPage(<ReviewEditor key="edit" user={user} edit/>)}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>;
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App/></BrowserRouter>);







