import { useEffect, useState } from 'react';
import { portafoliosApi } from '../services/api';

export default function PortafoliosView() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nombre, setNombre] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await portafoliosApi.list();
      setItems(data.portafolios || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function onCreate(event) {
    event.preventDefault();
    if (!nombre.trim()) return;
    setBusy(true);
    setError('');
    try {
      await portafoliosApi.create({ nombre: nombre.trim() });
      setNombre('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1>Portafolios</h1>

      <section className="card">
        <h2>Nuevo portafolio</h2>
        <form className="form-row" onSubmit={onCreate}>
          <input
            value={nombre}
            onChange={(event) => setNombre(event.target.value)}
            placeholder="Ej. Acciones locales"
            required
          />
          <button className="btn primary" disabled={busy}>
            {busy ? 'Creando…' : 'Crear portafolio'}
          </button>
        </form>
      </section>

      {error && <div className="card error">{error}</div>}

      <section className="card">
        <h2>Tus portafolios</h2>
        {loading ? (
          <p className="muted">Cargando…</p>
        ) : items.length === 0 ? (
          <p className="muted">Aun no tienes portafolios.</p>
        ) : (
          <div className="pf-list">
            {items.map((item) => (
              <div className="pf-item" key={item.id}>
                <h3>{item.nombre}</h3>
                <p className="muted">{item.descripcion || 'Sin descripcion'}</p>
                <small className="muted">
                  {item.moneda_base} · {item.transacciones} movimientos
                </small>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
