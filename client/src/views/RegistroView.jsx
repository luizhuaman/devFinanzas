import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';

export default function RegistroView() {
  const { register } = useAuth();
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(nombre, email, password);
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
          Crear cuenta
        </h1>
        <p className="muted">Empieza a registrar tus acciones locales y extranjeras.</p>

        <form onSubmit={onSubmit}>
          <label>
            Nombre
            <input value={nombre} onChange={(event) => setNombre(event.target.value)} required />
          </label>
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
              autoComplete="new-password"
              minLength={6}
              required
            />
          </label>

          {error && <div className="error">{error}</div>}

          <button className="btn primary" disabled={busy}>
            {busy ? 'Creando…' : 'Crear cuenta'}
          </button>
        </form>

        <button className="link" onClick={() => { window.location.hash = '#/login'; }}>
          Ya tengo cuenta
        </button>
      </div>
    </div>
  );
}
