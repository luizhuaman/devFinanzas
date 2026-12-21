import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { plantillasApi } from '../services/api.js';
import Modal from '../components/Modal.jsx';
import { money, todayIso } from '../utils/format.js';

const MONEDAS = ['PEN', 'USD'];

const CAMPOS_MONEDA = [
  { key: 'comision_compra_pct', label: 'Comision compra (%)', pct: true },
  { key: 'comision_venta_pct', label: 'Comision venta (%)', pct: true },
  { key: 'costo_operacion', label: 'Costo de operacion', money: true },
  { key: 'impuesto_pct', label: 'Impuesto (%)', pct: true },
  { key: 'costo_deposito', label: 'Costo de deposito', money: true },
  { key: 'costo_retiro', label: 'Costo de retiro', money: true },
];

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

function tarifaInicial(tarifa) {
  return {
    comision_compra_pct: String(tarifa?.comision_compra_pct ?? '0'),
    comision_venta_pct: String(tarifa?.comision_venta_pct ?? '0'),
    costo_operacion: String(tarifa?.costo_operacion ?? '0'),
    impuesto_pct: String(tarifa?.impuesto_pct ?? '0'),
    costo_deposito: String(tarifa?.costo_deposito ?? '0'),
    costo_retiro: String(tarifa?.costo_retiro ?? '0'),
  };
}

function inicializarMonedas(initial) {
  const existentes = initial?.valores?.monedas || [];
  const state = {};
  for (const cur of MONEDAS) {
    const existing = existentes.find((item) => item.moneda === cur);
    state[cur] = {
      activa: Boolean(existing) || (existentes.length === 0 && cur === 'PEN'),
      ...tarifaInicial(existing),
    };
  }
  return state;
}

function PlantillaModal({ brokers, initial, onClose, onDone }) {
  const esVersion = Boolean(initial?.broker);
  const [modo, setModo] = useState('existente');
  const [brokerId, setBrokerId] = useState(initial?.broker?.id || brokers[0]?.id || '');
  const [brokerNombre, setBrokerNombre] = useState('');
  const [vigenteDesde, setVigenteDesde] = useState(todayIso());
  const [monedas, setMonedas] = useState(() => inicializarMonedas(initial));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function toggleMoneda(cur) {
    setMonedas((prev) => ({
      ...prev,
      [cur]: { ...prev[cur], activa: !prev[cur].activa },
    }));
  }

  function setCampoMoneda(cur, key, value) {
    setMonedas((prev) => ({
      ...prev,
      [cur]: { ...prev[cur], [key]: value },
    }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    const activas = MONEDAS.filter((cur) => monedas[cur].activa);
    if (activas.length === 0) {
      setError('Activa al menos una moneda');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        vigente_desde: vigenteDesde,
        monedas: activas.map((cur) => ({
          moneda: cur,
          comision_compra_pct: Number(monedas[cur].comision_compra_pct),
          comision_venta_pct: Number(monedas[cur].comision_venta_pct),
          costo_operacion: Number(monedas[cur].costo_operacion),
          impuesto_pct: Number(monedas[cur].impuesto_pct),
          costo_deposito: Number(monedas[cur].costo_deposito),
          costo_retiro: Number(monedas[cur].costo_retiro),
        })),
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
        </div>

        {MONEDAS.map((cur) => (
          <div className="plantilla-moneda-box" key={cur}>
            <label className="plantilla-moneda-toggle">
              <input
                type="checkbox"
                checked={monedas[cur].activa}
                onChange={() => toggleMoneda(cur)}
              />
              <strong>{cur}</strong>
            </label>
            {monedas[cur].activa && (
              <div className="modal-grid">
                {CAMPOS_MONEDA.map((field) => (
                  <label key={`${cur}-${field.key}`}>
                    {field.label}
                    {field.money ? ` (${cur})` : ''}
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max={field.pct ? '100' : undefined}
                      value={monedas[cur][field.key]}
                      onChange={(event) => setCampoMoneda(cur, field.key, event.target.value)}
                      required
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        ))}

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
                          valores: ultima ? { monedas: ultima.monedas } : null,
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
                        <div className="plantilla-monedas">
                          {(p.monedas || []).map((m) => (
                            <div className="plantilla-moneda-row" key={m.moneda}>
                              <span className="plantilla-moneda-tag">{m.moneda}</span>
                              <div className="plantilla-metrics">
                                <span>
                                  Compra <strong>{Number(m.comision_compra_pct).toFixed(2)}%</strong>
                                </span>
                                <span>
                                  Venta <strong>{Number(m.comision_venta_pct).toFixed(2)}%</strong>
                                </span>
                                <span>
                                  Operacion <strong>{money(m.costo_operacion, m.moneda)}</strong>
                                </span>
                                <span>
                                  Impuesto <strong>{Number(m.impuesto_pct).toFixed(2)}%</strong>
                                </span>
                                <span>
                                  Deposito <strong>{money(m.costo_deposito, m.moneda)}</strong>
                                </span>
                                <span>
                                  Retiro <strong>{money(m.costo_retiro, m.moneda)}</strong>
                                </span>
                              </div>
                            </div>
                          ))}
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
