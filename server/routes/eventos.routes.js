const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { syncEventos, todayLimaIso } = require('../services/eventos.service');

const router = express.Router();

const TIPOS = ['resultados', 'dividendos', 'juntas', 'otros'];

function monthRange(mes) {
  const match = String(mes || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const endDate = new Date(Date.UTC(year, month, 0));
  const end = endDate.toISOString().slice(0, 10);
  return { start, end };
}

router.get('/', authenticate, async (req, res) => {
  try {
    const mes = String(req.query.mes || todayLimaIso().slice(0, 7));
    const range = monthRange(mes);
    if (!range) {
      return res.status(400).json({ error: 'Mes invalido (formato YYYY-MM)' });
    }

    const tipo = String(req.query.tipo || '').trim();
    const misActivos = String(req.query.misActivos || '').toLowerCase() === 'true';

    const conditions = ['e.fecha >= $1', 'e.fecha <= $2'];
    const params = [range.start, range.end];

    if (tipo && tipo !== 'todos') {
      if (!TIPOS.includes(tipo)) {
        return res.status(400).json({ error: 'Tipo de evento invalido' });
      }
      params.push(tipo);
      conditions.push(`e.tipo = $${params.length}`);
    }

    if (misActivos) {
      params.push(req.user.id);
      conditions.push(
        `e.simbolo IS NOT NULL AND UPPER(e.simbolo) IN (
           SELECT UPPER(a.simbolo)
           FROM transacciones t
           JOIN portafolios p ON p.id = t.portafolio_id
           JOIN activos a ON a.id = t.activo_id
           WHERE p.usuario_id = $${params.length}
         )`
      );
    }

    const { rows } = await query(
      `SELECT e.id, e.titulo, e.descripcion, e.tipo, e.fecha, e.simbolo,
              e.mercado, e.estimado, e.fuente, e.fuente_url,
              COALESCE(a.nombre, ms.nombre, e.simbolo) AS empresa
       FROM eventos e
       LEFT JOIN activos a ON UPPER(a.simbolo) = UPPER(e.simbolo)
       LEFT JOIN mercado_simbolos ms
         ON UPPER(ms.simbolo) = UPPER(e.simbolo) AND ms.mercado = e.mercado
       WHERE ${conditions.join(' AND ')}
       ORDER BY e.fecha ASC, e.titulo ASC`,
      params
    );

    const seen = new Set();
    const eventos = [];
    for (const row of rows) {
      const normalized = {
        ...row,
        fecha:
          row.fecha instanceof Date
            ? row.fecha.toISOString().slice(0, 10)
            : String(row.fecha).slice(0, 10),
      };
      const key = [
        normalized.fecha,
        normalized.tipo,
        String(normalized.simbolo || '').toUpperCase(),
        String(normalized.titulo || '').toLowerCase(),
      ].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      eventos.push(normalized);
    }

    return res.json({ eventos, mes, tipos: TIPOS });
  } catch (err) {
    console.error('eventos list error', err);
    return res.status(500).json({ error: 'Error al listar eventos' });
  }
});

router.post('/sync', async (req, res) => {
  const configured = process.env.EVENT_SYNC_SECRET;
  if (!configured) {
    return res.status(503).json({ error: 'Sincronizacion de eventos no configurada' });
  }

  const headerSecret = req.headers['x-sync-secret'];
  const auth = req.headers.authorization || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (headerSecret !== configured && bearer !== configured) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  try {
    const body = req.body || {};
    const result = await syncEventos({
      modo: body.modo || 'auto',
      desde: body.desde || null,
      hasta: body.hasta || null,
      dryRun: false,
      logger: console.log,
    });
    return res.json(result);
  } catch (err) {
    console.error('eventos sync error', err);
    return res.status(500).json({ error: 'Error al sincronizar eventos' });
  }
});

module.exports = router;
