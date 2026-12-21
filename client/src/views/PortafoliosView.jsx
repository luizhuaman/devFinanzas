import { useCallback, useEffect, useState } from 'react';
import { portafoliosApi } from '../services/api';
import PortafoliosCarousel from '../components/PortafoliosCarousel.jsx';
import PortafolioDetalleView from './PortafolioDetalleView.jsx';

const MONEDAS = ['PEN', 'USD'];

export default function PortafoliosView({ portfolioId }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [moneda, setMoneda] = useState(
    () => window.localStorage.getItem('df_portafolios_moneda') || 'USD'
  );
  const [createdId, setCreatedId] = useState('');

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

  useEffect(() => {
    window.localStorage.setItem('df_portafolios_moneda', moneda);
  }, [moneda]);

  const visibles = items.filter(
    (item) => item.id === createdId || (item.monedas || []).includes(moneda)
  );
  const selectedId =
    portfolioId && visibles.some((item) => item.id === portfolioId)
      ? portfolioId
      : visibles[0]?.id || '';

  useEffect(() => {
    if (loading || !portfolioId) return;
    if (visibles.some((item) => item.id === portfolioId)) return;
    if (visibles[0]) window.location.hash = `#/portafolios/${visibles[0].id}`;
  }, [loading, portfolioId, items, moneda, createdId]);

  function select(id) {
    window.location.hash = `#/portafolios/${id}`;
  }

  function chooseMoneda(value) {
    setCreatedId('');
    setMoneda(value);
  }

  function onCreated(id) {
    setCreatedId(id);
    load();
    select(id);
  }

  return (
    <div className="stack">
      <div className="market-head">
        <div>
          <h1>Portafolios</h1>
          <p className="muted market-sub">Portafolios con acciones en {moneda}</p>
        </div>
        <div className="currency-toggle" role="group" aria-label="Moneda">
          {MONEDAS.map((cur) => (
            <button
              key={cur}
              type="button"
              className={moneda === cur ? 'active' : ''}
              onClick={() => chooseMoneda(cur)}
            >
              {cur}
            </button>
          ))}
        </div>
      </div>

      {loading && items.length === 0 ? (
        <div className="card">
          <p className="muted">Cargando portafolios…</p>
        </div>
      ) : (
        <>
          <PortafoliosCarousel
            items={visibles}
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
          ) : visibles.length === 0 ? (
            <div className="card">
              <h2>Sin portafolios en {moneda}</h2>
              <p className="muted">Ningun portafolio tiene acciones en {moneda}.</p>
            </div>
          ) : selectedId ? (
            <PortafolioDetalleView id={selectedId} moneda={moneda} onChanged={load} />
          ) : null}
        </>
      )}
    </div>
  );
}
