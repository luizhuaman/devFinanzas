import { useState } from 'react';
import Modal from '../Modal.jsx';
import { portafoliosApi } from '../../services/api.js';
import { money, todayIso } from '../../utils/format.js';
import { resolverPlantilla, resolverVersionPlantilla } from '../../utils/plantillas.js';

export default function EfectivoModal({
  portafolioId,
  saldos,
  broker,
  plantillas,
  onClose,
  onDone,
}) {
  const [tipo, setTipo] = useState('deposito');
  const [fecha, setFecha] = useState(todayIso());
  const [moneda, setMoneda] = useState('PEN');
  const [monto, setMonto] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const disponible = Number(saldos?.[moneda] || 0);
  const version = resolverVersionPlantilla(plantillas, fecha);
  const plantilla = resolverPlantilla(plantillas, fecha, moneda);
  const costo = plantilla
    ? Number(
        tipo === 'deposito' ? plantilla.costo_deposito || 0 : plantilla.costo_retiro || 0
      )
    : 0;
  const montoNum = Number(monto) || 0;
  const neto = tipo === 'deposito' ? montoNum - costo : montoNum + costo;

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await portafoliosApi.addEfectivo(portafolioId, {
        tipo,
        fecha,
        moneda,
        monto: Number(monto),
      });
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Agregar efectivo" onClose={onClose}>
      <form className="modal-form" onSubmit={onSubmit}>
        <div className="modal-grid">
          <div className="field-block">
            <span className="field-label">Tipo</span>
            <div className="segmented">
              <button
                type="button"
                className={tipo === 'deposito' ? 'seg active' : 'seg'}
                onClick={() => setTipo('deposito')}
              >
                Depositar
              </button>
              <button
                type="button"
                className={tipo === 'retiro' ? 'seg active' : 'seg'}
                onClick={() => setTipo('retiro')}
              >
                Retirar
              </button>
            </div>
          </div>
          <label>
            Fecha
            <input type="date" value={fecha} onChange={(event) => setFecha(event.target.value)} required />
          </label>
          <label>
            Moneda
            <select value={moneda} onChange={(event) => setMoneda(event.target.value)}>
              <option value="PEN">PEN - Sol Peruano</option>
              <option value="USD">USD - Dolar</option>
            </select>
          </label>
          <label>
            Monto
            <div className="input-prefix">
              <span>{moneda}</span>
              <input
                type="number"
                step="any"
                min="0"
                value={monto}
                onChange={(event) => setMonto(event.target.value)}
                required
              />
            </div>
          </label>
          <label>
            {tipo === 'deposito' ? 'Costo de deposito' : 'Costo de retiro'}
            {plantilla ? ` (${plantilla.nombre})` : ''}
            <input value={money(costo, moneda)} readOnly className="readonly" />
          </label>
        </div>

        {!broker && (
          <div className="error">
            Este portafolio no tiene un broker asignado. Asignalo en la cabecera del portafolio.
          </div>
        )}
        {broker && !version && (
          <div className="error">
            No hay una plantilla vigente de {broker.nombre} para la fecha seleccionada.
          </div>
        )}
        {broker && version && !plantilla && (
          <div className="error">
            La plantilla {version.nombre} no tiene configuracion para {moneda}.
          </div>
        )}

        <p className="muted modal-hint">
          Efectivo disponible en {moneda}: {money(disponible, moneda)}
          {plantilla && montoNum > 0
            ? tipo === 'deposito'
              ? ` · Neto acreditado: ${money(neto, moneda)}`
              : ` · Total debitado: ${money(neto, moneda)}`
            : ''}
        </p>

        {error && <div className="error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={busy || !plantilla}>
            {busy ? 'Agregando…' : 'Agregar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
