const RECOMENDACIONES = {
  strong_buy: 'Compra fuerte',
  buy: 'Compra',
  hold: 'Mantener',
  underperform: 'Rendimiento inferior',
  sell: 'Venta',
};

export function recomendacionLabel(key) {
  if (!key) return '—';
  return RECOMENDACIONES[String(key).toLowerCase()] || String(key);
}
