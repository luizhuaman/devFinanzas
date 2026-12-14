import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';

export default function LoginView() {
  const { login } = useAuth();
  const [email, setEmail] = useState('demo@finanzas.local');
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <ThemeToggle className="auth-theme-toggle" />
      <div className="auth-card">
        <h1>
          Dev<span>Finanzas</span>
        </h1>
        <p className="muted">Tu portafolio, en cualquier pantalla.</p>

        <form onSubmit={onSubmit}>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </label>
          <label>
            Contrasena
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>

          {error && <div className="error">{error}</div>}

          <button className="btn primary" disabled={busy}>
            {busy ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>

        <button className="link" onClick={() => { window.location.hash = '#/registro'; }}>
          Crear una cuenta
        </button>
        <p className="hint">Demo: demo@finanzas.local / demo1234</p>
      </div>
    </div>
  );
}
