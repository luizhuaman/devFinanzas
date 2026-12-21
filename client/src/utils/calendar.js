export const TIPOS_EVENTO = [
  { key: 'todos', label: 'Todos' },
  { key: 'resultados', label: 'Resultados' },
  { key: 'dividendos', label: 'Dividendos' },
  { key: 'juntas', label: 'Juntas' },
  { key: 'otros', label: 'Otros' },
];

const TIPO_LABELS = {
  resultados: 'Resultados',
  dividendos: 'Dividendos',
  juntas: 'Juntas',
  otros: 'Otros',
};

const FUENTE_LABELS = {
  alpha_vantage: 'Alpha Vantage',
  yahoo: 'Yahoo Finance',
  sec: 'SEC EDGAR',
  smv: 'SMV',
  seed: 'Seed',
};

export function fechaHoyLocal() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function mesActual() {
  return fechaHoyLocal().slice(0, 7);
}

export function desplazarMes(mes, delta) {
  const [year, month] = String(mes).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function etiquetaMes(mes) {
  const [year, month] = String(mes).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, 1));
  const text = new Intl.DateTimeFormat('es-PE', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function construirCuadriculaMes(mes) {
  const [year, month] = String(mes).split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const start = new Date(Date.UTC(year, month - 1, 1 - offset));
  const cells = [];
  for (let index = 0; index < 42; index += 1) {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    cells.push({
      fecha: date.toISOString().slice(0, 10),
      dia: date.getUTCDate(),
      delMes: date.getUTCMonth() === month - 1,
    });
  }
  return cells;
}

export function fechaLarga(iso) {
  const [year, month, day] = String(iso).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const text = new Intl.DateTimeFormat('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function etiquetaTipo(tipo) {
  return TIPO_LABELS[tipo] || tipo;
}

export function etiquetaFuente(fuente) {
  return FUENTE_LABELS[fuente] || fuente;
}
