const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

function publicUser(row) {
  return {
    id: row.id,
    nombre: row.nombre,
    email: row.email,
    rol: row.rol,
    activo: row.activo,
  };
}

function signTokens(user) {
  const accessToken = jwt.sign(
    { sub: user.id, email: user.email, nombre: user.nombre, rol: user.rol },
    process.env.JWT_SECRET,
    { expiresIn: process.env.ACCESS_TOKEN_TTL || '30m' }
  );

  const refreshToken = jwt.sign(
    { sub: user.id, type: 'refresh' },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.REFRESH_TOKEN_TTL || '30d' }
  );

  return { accessToken, refreshToken };
}

router.post('/register', async (req, res) => {
  try {
    const { nombre, email, password } = req.body || {};

    if (!nombre || !email || !password) {
      return res.status(400).json({ error: 'nombre, email y password son obligatorios' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'La contrasena debe tener al menos 6 caracteres' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const exists = await query('SELECT id FROM usuarios WHERE email = $1', [normalizedEmail]);
    if (exists.rowCount > 0) {
      return res.status(409).json({ error: 'El email ya esta registrado' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const { rows } = await query(
      `INSERT INTO usuarios (nombre, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, nombre, email, rol, activo, created_at`,
      [String(nombre).trim(), normalizedEmail, passwordHash]
    );

    const user = rows[0];
    return res.status(201).json({ user: publicUser(user), ...signTokens(user) });
  } catch (err) {
    console.error('register error', err);
    return res.status(500).json({ error: 'Error al registrar usuario' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'email y password son obligatorios' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const { rows } = await query(
      'SELECT id, nombre, email, password_hash, rol, activo FROM usuarios WHERE email = $1',
      [normalizedEmail]
    );

    const user = rows[0];
    if (!user || !user.activo) {
      return res.status(401).json({ error: 'Credenciales invalidas' });
    }

    const ok = await bcrypt.compare(String(password), user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Credenciales invalidas' });
    }

    return res.json({ user: publicUser(user), ...signTokens(user) });
  } catch (err) {
    console.error('login error', err);
    return res.status(500).json({ error: 'Error al iniciar sesion' });
  }
});

router.post('/refresh', async (req, res) => {
  try {
    const refreshToken = req.body?.refreshToken || req.headers['x-refresh-token'];
    if (!refreshToken) {
      return res.status(400).json({ error: 'refreshToken es obligatorio' });
    }

    let payload;
    try {
      payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch {
      return res.status(401).json({ error: 'Refresh token invalido o expirado' });
    }

    if (payload.type !== 'refresh') {
      return res.status(401).json({ error: 'Token invalido' });
    }

    const { rows } = await query(
      'SELECT id, nombre, email, rol, activo FROM usuarios WHERE id = $1',
      [payload.sub]
    );

    const user = rows[0];
    if (!user || !user.activo) {
      return res.status(401).json({ error: 'Usuario no disponible' });
    }

    return res.json({ user: publicUser(user), ...signTokens(user) });
  } catch (err) {
    console.error('refresh error', err);
    return res.status(500).json({ error: 'Error al refrescar la sesion' });
  }
});

router.get('/me', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      'SELECT id, nombre, email, rol, activo, created_at FROM usuarios WHERE id = $1',
      [req.user.id]
    );

    if (rows.rowCount === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    return res.json({ user: publicUser(rows[0]) });
  } catch (err) {
    console.error('me error', err);
    return res.status(500).json({ error: 'Error al obtener el usuario' });
  }
});

module.exports = router;
