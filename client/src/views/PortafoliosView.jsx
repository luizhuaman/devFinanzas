import { useCallback, useEffect, useState } from 'react';
import { portafoliosApi } from '../services/api';
import PortafoliosCarousel from '../components/PortafoliosCarousel.jsx';
import PortafolioDetalleView from './PortafolioDetalleView.jsx';

export default function PortafoliosView({ portfolioId }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selectedId = portfolioId || items[0]?.id || '';

  function select(id) {
    window.location.hash = `#/portafolios/${id}`;
  }

  function onCreated(id) {
    load();
    select(id);
  }

  return (
    <div className="stack">
      {loading && items.length === 0 ? (
        <>
          <h1>Portafolios</h1>
          <div className="card">
            <p className="muted">Cargando portafolios…</p>
          </div>
        </>
      ) : (
        <>
          <PortafoliosCarousel
            items={items}
            activeId={selectedId}
            onSelect={select}
            onCreated={onCreated}
          />
          {error && <div className="card error">{error}</div>}
          {items.length === 0 ? (
            <div className="card">
              <h2>Sin portafolios</h2>
              <p className="muted">
                Usa el boton + para crear tu primer portafolio y asociarlo a un broker.
              </p>
            </div>
          ) : selectedId ? (
            <PortafolioDetalleView id={selectedId} onChanged={load} />
          ) : null}
        </>
      )}
    </div>
  );
}
