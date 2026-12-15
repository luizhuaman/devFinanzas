import { useState } from 'react';
import Modal from '../Modal.jsx';
import { portafoliosApi } from '../../services/api.js';
import { todayIso } from '../../utils/format.js';

export default function DividendoModal({ portafolioId, activos, onClose, onDone }) {
  const [activoId, setActivoId] = useState(activos[0]?.id || '');
  const [dividendoTipo, setDividendoTipo] = useState('efectivo');
  const [fecha, setFecha] = useState(todayIso());
  const [cantidad, setCantidad] = useState('');
  const [monto, setMonto] = useState('');
  const [moneda, setMoneda] = useState(activos[0]?.moneda || 'USD');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await portafoliosApi.addDividendo(portafolioId, {
        activo_id: activoId,
        dividendo_tipo: dividendoTipo,
        fecha,
        cantidad: dividendoTipo === 'acciones' ? Number(cantidad) : undefined,
        monto: dividendoTipo === 'efectivo' ? Number(monto) : undefined,
        moneda: dividendoTipo === 'efectivo' ? moneda : undefined,
        notas: notas.trim() || undefined,
      });
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Registrar dividendo" onClose={onClose}>
      {activos.length === 0 ? (
        <p className="muted">Primero registra una empresa/accion desde el movimiento de Acciones.</p>
      ) : (
        <form className="modal-form" onSubmit={onSubmit}>
          <div className="modal-grid">
            <label>
              Empresa / Accion
              <select
                value={activoId}
                onChange={(event) => {
                  setActivoId(event.target.value);
                  const found = activos.find((item) => item.id === event.target.value);
                  if (found?.moneda) setMoneda(found.moneda);
                }}
                required
              >
                {activos.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.simbolo} — {item.nombre}
                  </option>
                ))}
              </select>
            </label>
            <div className="field-block">
              <span className="field-label">Tipo de dividendo</span>
              <div className="segmented">
                <button
                  type="button"
                  className={dividendoTipo === 'acciones' ? 'seg active' : 'seg'}
                  onClick={() => setDividendoTipo('acciones')}
                >
                  Acciones liberadas
                </button>
                <button
                  type="button"
                  className={dividendoTipo === 'efectivo' ? 'seg active' : 'seg'}
                  onClick={() => setDividendoTipo('efectivo')}
                >
                  Efectivo
                </button>
              </div>
            </div>
          </div>

          <div className="modal-grid">
            <label>
              Fecha
              <input type="date" value={fecha} onChange={(event) => setFecha(event.target.value)} required />
            </label>
            {dividendoTipo === 'acciones' ? (
              <label>
                Cantidad de acciones liberadas
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={cantidad}
                  onChange={(event) => setCantidad(event.target.value)}
                  required
                />
              </label>
            ) : (
              <>
                <label>
                  Moneda
                  <select value={moneda} onChange={(event) => setMoneda(event.target.value)}>
                    <option value="PEN">PEN - Sol Peruano</option>
                    <option value="USD">USD - Dolar</option>
                  </select>
                </label>
                <label>
                  Monto
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={monto}
                    onChange={(event) => setMonto(event.target.value)}
                    required
                  />
                </label>
              </>
            )}
          </div>

          <label>
            Notas (opcional)
            <input value={notas} onChange={(event) => setNotas(event.target.value)} />
          </label>

          <p className="muted modal-hint">
            {dividendoTipo === 'acciones'
              ? 'Las acciones liberadas aumentan tu posicion sin costo.'
              : 'El dividendo en efectivo se abona al saldo de efectivo del portafolio.'}
          </p>

          {error && <div className="error">{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn ghost" onClick={onClose}>
              Cancelar
            </button>
            <button className="btn primary" disabled={busy}>
              {busy ? 'Registrando…' : 'Agregar'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
