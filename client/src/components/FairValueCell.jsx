import { Info } from 'lucide-react';

function money(value, moneda = 'USD', decimals = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: moneda || 'USD',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(Number(value));
  } catch {
    return Number(value).toFixed(decimals);
  }
}

function rangeMoney(value, moneda = 'USD') {
  return money(value, moneda, 0);
}

function posicion(valor, minimo, maximo) {
  const v = Number(valor);
  const min = Number(minimo);
  const max = Number(maximo);
  if (!Number.isFinite(v) || !Number.isFinite(min) || !Number.isFinite(max)) return 50;
  if (max <= min) return 50;
  return Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100));
}

export function FairValueRange({ valor, minimo, maximo, moneda = 'USD', large = false }) {
  if (valor === null || valor === undefined || minimo === null || maximo === null) {
    return null;
  }
  const left = posicion(valor, minimo, maximo);
  const aria = `Valor ${money(valor, moneda)} en rango de ${money(minimo, moneda)} a ${money(
    maximo,
    moneda
  )}`;
  return (
    <div className={`fv-range ${large ? 'fv-range-lg' : ''}`}>
      <div className="fv-bar" role="img" aria-label={aria}>
        <span className="fv-bar-line" />
        <span className="fv-bar-dot" style={{ left: `${left}%` }} />
      </div>
      <div className="fv-range-labels">
        <span>{rangeMoney(minimo, moneda)}</span>
        <span>{rangeMoney(maximo, moneda)}</span>
      </div>
    </div>
  );
}

export default function FairValueCell({ valoracion, simbolo, onOpen }) {
  const disponible = Boolean(valoracion && valoracion.fair_value !== null && valoracion.fair_value !== undefined);
  if (!disponible) {
    return (
      <div className="fv-cell fv-cell-empty">
        <button
          type="button"
          className="fv-info"
          onClick={onOpen}
          aria-label={`Ver detalle de valoracion de ${simbolo}`}
          title="Ver detalle de valoracion"
        >
          <Info size={14} />
        </button>
        <button
          type="button"
          className="fv-main"
          onClick={onOpen}
          title="Sin valoracion disponible"
        >
          <span className="fv-value muted">—</span>
        </button>
      </div>
    );
  }

  const moneda = valoracion.moneda || 'USD';
  return (
    <div className="fv-cell">
      <button
        type="button"
        className="fv-info"
        onClick={onOpen}
        aria-label={`Ver detalle de modelos de valoracion de ${simbolo}`}
        title="Ver detalle de modelos"
      >
        <Info size={14} />
      </button>
      <button
        type="button"
        className="fv-main"
        onClick={onOpen}
        title={`Fair value ${money(valoracion.fair_value, moneda)} · promedio de ${
          valoracion.modelos_incluidos
        } modelos`}
      >
        <span className="fv-value">{money(valoracion.fair_value, moneda)}</span>
        <FairValueRange
          valor={valoracion.fair_value}
          minimo={valoracion.minimo}
          maximo={valoracion.maximo}
          moneda={moneda}
        />
      </button>
    </div>
  );
}
