import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { plantillasApi } from '../services/api.js';
import Modal from '../components/Modal.jsx';
import { money, todayIso } from '../utils/format.js';

const MONEDAS = ['PEN', 'USD'];

const ESTADO_LABEL = {
  vigente: 'Vigente',
  programada: 'Programada',
  historica: 'Historica',
};

function fechaCorta(value) {
  if (!value) return '';
  const [y, m, d] = String(value).split('-');
  return y && m && d ? `${d}/${m}/${y}` : value;
}

function PlantillaModal({ brokers, initial, onClose, onDone }) {
  const esVersion = Boolean(initial?.broker);
  const [modo, setModo] = useState('existente');
  const [brokerId, setBrokerId] = useState(initial?.broker?.id || brokers[0]?.id || '');
  const [brokerNombre, setBrokerNombre] = useState('');
  const [vigenteDesde, setVigenteDesde] = useState(todayIso());
  const [compra, setCompra] = useState(initial?.valores?.comision_compra_pct ?? '0');
  const [venta, setVenta] = useState(initial?.valores?.comision_venta_pct ?? '0');
  const [costoDeposito, setCostoDeposito] = useState(initial?.valores?.costo_deposito ?? '0');
  const [costoRetiro, setCostoRetiro] = useState(initial?.valores?.costo_retiro ?? '0');
  const [moneda, setMoneda] = useState(initial?.valores?.moneda || 'PEN');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = {
        vigente_desde: vigenteDesde,
        comision_compra_pct: Number(compra),
        comision_venta_pct: Number(venta),
        costo_deposito: Number(costoDeposito),
        costo_retiro: Number(costoRetiro),
        moneda,
      };
      if (esVersion || modo === 'existente') {
        payload.broker_id = brokerId;
      } else {
        payload.broker_nombre = brokerNombre;
      }
      await plantillasApi.create(payload);
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={esVersion ? 'Nueva version de plantilla' : 'Nueva plantilla'} onClose={onClose}>
      <form className="modal-form" onSubmit={onSubmit}>
        {esVersion ? (
          <div className="field-block">
            <span className="field-label">Broker</span>
            <div className="broker-fixed">{initial.broker.nombre}</div>
          </div>
        ) : (
          <>
            <div className="modal-grid">
              <div className="field-block">
                <span className="field-label">Broker</span>
                <div className="segmented">
                  <button
                    type="button"
                    className={modo === 'existente' ? 'seg active' : 'seg'}
                    onClick={() => setModo('existente')}
                    disabled={brokers.length === 0}
                  >
                    Existente
                  </button>
                  <button
                    type="button"
                    className={modo === 'nuevo' ? 'seg active' : 'seg'}
                    onClick={() => setModo('nuevo')}
                  >
                    Nuevo
                  </button>
                </div>
              </div>
              {modo === 'existente' ? (
                <label>
                  Seleccionar broker
                  <select
                    value={brokerId}
                    onChange={(event) => setBrokerId(event.target.value)}
                    required
                  >
                    {brokers.map((broker) => (
                      <option key={broker.id} value={broker.id}>
                        {broker.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label>
                  Nombre del broker
                  <input
                    value={brokerNombre}
                    onChange={(event) => setBrokerNombre(event.target.value)}
                    placeholder="Ej. Trii"
                    required
                  />
                </label>
              )}
            </div>
          </>
        )}

        <div className="modal-grid">
          <label>
            Vigente desde
            <input
              type="date"
              value={vigenteDesde}
              onChange={(event) => setVigenteDesde(event.target.value)}
              required
            />
          </label>
          <label>
            Moneda de costos fijos
            <select value={moneda} onChange={(event) => setMoneda(event.target.value)}>
              <option value="PEN">PEN - Sol Peruano</option>
              <option value="USD">USD - Dolar</option>
            </select>
          </label>
          <label>
            Comision compra (%)
            <input
              type="number"
              step="any"
              min="0"
              max="100"
              value={compra}
              onChange={(event) => setCompra(event.target.value)}
              required
            />
          </label>
          <label>
            Comision venta (%)
            <input
              type="number"
              step="any"
              min="0"
              max="100"
              value={venta}
              onChange={(event) => setVenta(event.target.value)}
              required
            />
          </label>
          <label>
            Costo deposito ({moneda})
            <input
              type="number"
              step="any"
              min="0"
              value={costoDeposito}
              onChange={(event) => setCostoDeposito(event.target.value)}
              required
            />
          </label>
          <label>
            Costo retiro ({moneda})
            <input
              type="number"
              step="any"
              min="0"
              value={costoRetiro}
              onChange={(event) => setCostoRetiro(event.target.value)}
              required
            />
          </label>
        </div>

        <p className="muted modal-hint">
          Esta version se aplicara automaticamente a los movimientos con fecha desde el{' '}
          {fechaCorta(vigenteDesde)} en adelante. Los movimientos anteriores conservan su costo
          historico.
        </p>

        {error && <div className="error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar plantilla'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function PlantillasView() {
  const [brokers, setBrokers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await plantillasApi.list();
      setBrokers(data.brokers || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function onDone() {
    setModal(null);
    load();
  }

  const totalVersiones = brokers.reduce((sum, broker) => sum + broker.plantillas.length, 0);

  return (
    <div className="stack plantillas-view">
      <div className="market-head">
        <div>
          <h1>Plantillas</h1>
          <p className="muted market-sub">
            Comisiones por broker y versiones con fecha de vigencia. Cada portafolio usa la
            plantilla vigente segun la fecha del movimiento.
          </p>
        </div>
        <button type="button" className="btn primary plantillas-add" onClick={() => setModal({})}>
          <Plus size={16} /> Nueva plantilla
        </button>
      </div>

      {error && <div className="card error">{error}</div>}

      {loading ? (
        <div className="card">
          <p className="muted">Cargando plantillas…</p>
        </div>
      ) : brokers.length === 0 ? (
        <div className="card">
          <p className="muted">
            Aun no hay brokers registrados. Crea la primera plantilla (por ejemplo, Trii v1) para
            asociarla a tus portafolios.
          </p>
        </div>
      ) : (
        <>
          <p className="muted news-count">
            {brokers.length} {brokers.length === 1 ? 'broker' : 'brokers'} · {totalVersiones}{' '}
            {totalVersiones === 1 ? 'version' : 'versiones'}
          </p>
          <div className="plantillas-list">
            {brokers.map((broker) => {
              const ultima = broker.plantillas[0];
              return (
                <section className="card plantilla-card" key={broker.id}>
                  <div className="plantilla-head">
                    <div>
                      <h2>{broker.nombre}</h2>
                      <p className="muted plantilla-sub">
                        {broker.plantillas.length}{' '}
                        {broker.plantillas.length === 1 ? 'version' : 'versiones'}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn ghost plantilla-version-btn"
                      onClick={() =>
                        setModal({
                          broker,
                          valores: ultima
                            ? {
                                comision_compra_pct: ultima.comision_compra_pct,
                                comision_venta_pct: ultima.comision_venta_pct,
                                costo_deposito: ultima.costo_deposito,
                                costo_retiro: ultima.costo_retiro,
                                moneda: ultima.moneda,
                              }
                            : null,
                        })
                      }
                    >
                      Nueva version
                    </button>
                  </div>

                  <div className="plantilla-versions">
                    {broker.plantillas.map((p) => (
                      <div className="plantilla-row" key={p.id}>
                        <div className="plantilla-row-title">
                          <strong>{p.nombre}</strong>
                          <span className={`plantilla-badge ${p.estado}`}>
                            {ESTADO_LABEL[p.estado] || p.estado}
                          </span>
                          <small className="muted">Vigente desde {fechaCorta(p.vigente_desde)}</small>
                        </div>
                        <div className="plantilla-metrics">
                          <span>
                            Compra <strong>{Number(p.comision_compra_pct).toFixed(2)}%</strong>
                          </span>
                          <span>
                            Venta <strong>{Number(p.comision_venta_pct).toFixed(2)}%</strong>
                          </span>
                          <span>
                            Deposito <strong>{money(p.costo_deposito, p.moneda)}</strong>
                          </span>
                          <span>
                            Retiro <strong>{money(p.costo_retiro, p.moneda)}</strong>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      {modal && (
        <PlantillaModal
          brokers={brokers}
          initial={modal.broker ? modal : null}
          onClose={() => setModal(null)}
          onDone={onDone}
        />
      )}
    </div>
  );
}
