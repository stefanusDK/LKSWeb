import { Activity, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
 import { useEffect, useState } from 'react';
import { HashRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { api, getUser } from './api';
import Crud from './Crud';
import Schedule from './Schedule';
import Booked from './Booked';
import './style.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)


function Page({ title, children })
 {
  useEffect(()=> {document.title = `${title} | WebTech Tower`; }, [title]);
  return<main>
    <h1>
      {title}
    </h1>
    {children}
  </main>
 }

 function Login({ onLogin}) {
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    try {
      const data = await api ('/auth/login', 'POST', Object.fromEntries(new FormData(e.target)));
      localStorage.setItem ('user',JSON.stringify(data));
      onLogin(data); 

    } catch (err) { setError (err.message); }
  }
  return (
    <Page title="Login">
    <form onSubmit={submit}>
      <label> Username<input name='username' required minLength="3"></input></label>
      <label> Password <input name='password' type='password' required minLength="6"></input></label>
      {error && <p className='error'>{error}</p>}
      <button> Log In</button>

    </form>
    </Page>
  )
  
  function App() {
    const[user, setUser] = useState(getUser);
    if (!user) return <Login onLogin={setUser} /> ;
    const admin = user.role === 'admin';
    const menu = admin ? ['branch', 'room', 'Activity', 'schedule'] : ['schedule', 'booked-rooms'];
    const page = (name) =>
      name === 'schedule' ? <Schedule admin={admin} />:
      name === 'booked-rooms' ? <Booked /> : <Crud key={name} />;

   async function logout() {
    try { await api('/auth/logout', 'POST'); } catch { /* token is removed below anyway */ }
    localStorage.removeItem('user');
    setUser(null);
  }

  return (
    <HashRouter>
      <nav>
        {menu.map((m) => <NavLink key={m} to={`/${m}`}>{m.replace('-', ' ')}</NavLink>)}
        <span>{user.full_name || user.name || user.username}</span>
        <button onClick={logout}>Log out</button>
      </nav>
      <Routes>
        {menu.map((m) => (
          <Route key={m} path={`/${m}`} element={<Page key={m} title={m.replace('-', ' ')}>{page(m)}</Page>} />
        ))}
        <Route path="*" element={<Navigate to={`/${menu[0]}`} replace />} />
      </Routes>
    </HashRouter>
  );
}

createRoot(document.getElementById('root')).render(<App />);