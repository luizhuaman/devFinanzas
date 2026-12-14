import { useAuth } from '../context/AuthContext.jsx';

export default function PerfilView() {
  const { user, logout } = useAuth();

  return (
    <div className="stack">
      <h1>Perfil</h1>
      <section className="card">
        <h2>Cuenta</h2>
        <div className="positions">
          <div className="position-row">
            <span className="muted">Nombre</span>
            <strong>{user?.nombre}</strong>
          </div>
          <div className="position-row">
            <span className="muted">Email</span>
            <strong>{user?.email}</strong>
          </div>
          <div className="position-row">
            <span className="muted">Rol</span>
            <strong>{user?.rol}</strong>
          </div>
        </div>
      </section>

      <button className="btn primary" onClick={logout}>
        Cerrar sesion
      </button>
    </div>
  );
}
