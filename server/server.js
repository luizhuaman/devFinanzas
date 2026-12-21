require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { checkConnection } = require('./config/db');

const app = express();

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5180')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const allowVercelPreviews = String(process.env.ALLOW_VERCEL_PREVIEWS).toLowerCase() === 'true';

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      if (allowVercelPreviews && /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/', (req, res) => {
  res.json({ name: 'dev_finanzas API', docs: '/api/health' });
});

app.get('/api/health', async (req, res) => {
  try {
    await checkConnection();
    res.json({ status: 'ok', db: 'up' });
  } catch {
    res.status(503).json({ status: 'degraded', db: 'down' });
  }
});

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/portafolios', require('./routes/portafolios.routes'));
app.use('/api/dashboard', require('./routes/dashboard.routes'));
app.use('/api/noticias', require('./routes/noticias.routes'));
app.use('/api/mercado', require('./routes/mercado.routes'));
app.use('/api/activos', require('./routes/activos.routes'));
app.use('/api/plantillas', require('./routes/plantillas.routes'));
app.use('/api/eventos', require('./routes/eventos.routes'));
app.use('/api/valoracion', require('./routes/valoracion.routes'));

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, next) => {
  console.error('Unhandled error', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const port = process.env.PORT || 5001;

if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`dev_finanzas API listening on :${port}`);
    const { startEventosScheduler } = require('./services/eventosScheduler');
    startEventosScheduler();
  });
}

module.exports = app;
