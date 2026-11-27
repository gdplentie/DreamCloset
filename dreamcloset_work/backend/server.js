require('dotenv').config();

const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);

const app = express();
const PORT = Number(process.env.PORT || 3001);
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
const SESSION_SECRET = process.env.SESSION_SECRET;
const COOKIE_NAME = 'dreamcloset_session';
const isProduction = process.env.NODE_ENV === 'production';

if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  console.error('ERRO: configure SESSION_SECRET com pelo menos 32 caracteres no backend/.env');
  process.exit(1);
}

app.use(cors({ origin: FRONTEND_ORIGIN, credentials: true }));
app.use(express.json({ limit: '2mb' }));

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'dreamcloset',
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
});

function setSessionCookie(res, userId) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({ sub: String(userId), iat: issuedAt, exp: issuedAt + 7 * 24 * 60 * 60 })).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const token = `${payload}.${signature}`;
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  });
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  const entry = header.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
}

function requireAuth(req, res, next) {
  try {
    const token = readCookie(req, COOKIE_NAME);
    if (!token) return res.status(401).json({ erro: 'Faça login para continuar.' });
    const parts = token.split('.');
    if (parts.length !== 2) throw new Error('Token inválido');
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(parts[0]).digest();
    const received = Buffer.from(parts[1], 'base64url');
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) throw new Error('Assinatura inválida');
    const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) throw new Error('Token expirado');
    req.userId = Number(payload.sub);
    if (!Number.isInteger(req.userId) || req.userId <= 0) throw new Error('ID inválido');
    next();
  } catch {
    clearSessionCookie(res);
    return res.status(401).json({ erro: 'Sessão expirada. Entre novamente.' });
  }
}

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function publicUser(row) {
  return {
    id: row.id,
    name: row.nome,
    email: row.email,
    joinedAt: row.criado_em || null,
    settings: {
      darkMode: Boolean(row.tema_escuro),
      colorblindMode: ({ 0: 'none', 1: 'protanopia', 2: 'deuteranopia', 3: 'tritanopia' })[Number(row.tema_acessibilidade)] || 'none',
      fontSize: Number(row.tamanho_fonte) || 16,
    },
  };
}

async function findUserById(id) {
  const [rows] = await pool.execute(
    'SELECT id, nome, email, tema_escuro, tema_acessibilidade, tamanho_fonte FROM usuario WHERE id = ? LIMIT 1',
    [id]
  );
  return rows[0] || null;
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    console.error('Falha no health check:', error.message);
    res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

app.post('/api/auth/signup', async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = normalizeEmail(req.body.email);
  const password = req.body.password;

  if (name.length < 2 || name.length > 100) return res.status(400).json({ erro: 'O nome deve ter entre 2 e 100 caracteres.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) return res.status(400).json({ erro: 'Informe um e-mail válido de até 100 caracteres.' });
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) return res.status(400).json({ erro: 'A senha deve ter entre 8 e 72 caracteres.' });

  try {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = await scrypt(password, salt, 64);
    const hash = `scrypt$${salt}$${derived.toString('hex')}`;
    const [result] = await pool.execute(
      'INSERT INTO usuario (nome, nome_completo, senha, email, tema_escuro, tema_acessibilidade, tamanho_fonte) VALUES (?, ?, ?, ?, 0, 0, 16)',
      [name, name, hash, email]
    );
    const user = await findUserById(result.insertId);
    setSessionCookie(res, result.insertId);
    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
    if (error.code === 'ER_DATA_TOO_LONG' || error.code === 'ER_BAD_FIELD_ERROR') {
      console.error('Estrutura da tabela usuario incompatível:', error.message);
      return res.status(500).json({ erro: 'A estrutura da tabela usuario precisa ser atualizada conforme as instruções de instalação.' });
    }
    console.error('Erro no cadastro:', error);
    return res.status(500).json({ erro: 'Não foi possível criar a conta.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = req.body.password;
  if (!email || typeof password !== 'string' || !password) return res.status(400).json({ erro: 'Informe e-mail e senha.' });

  try {
    const [rows] = await pool.execute(
      'SELECT id, nome, email, senha, tema_escuro, tema_acessibilidade, tamanho_fonte FROM usuario WHERE email = ? LIMIT 1',
      [email]
    );
    const row = rows[0];
    let valid = false;
    if (row && typeof row.senha === 'string') {
      const parts = row.senha.split('$');
      if (parts.length === 3 && parts[0] === 'scrypt') {
        const candidate = await scrypt(password, parts[1], 64);
        const stored = Buffer.from(parts[2], 'hex');
        valid = stored.length === candidate.length && crypto.timingSafeEqual(stored, candidate);
      }
    }
    if (!valid) return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
    setSessionCookie(res, row.id);
    return res.json({ user: publicUser(row) });
  } catch (error) {
    console.error('Erro no login:', error);
    return res.status(500).json({ erro: 'Não foi possível realizar o login.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const user = await findUserById(req.userId);
    if (!user) { clearSessionCookie(res); return res.status(401).json({ erro: 'Conta não encontrada.' }); }
    return res.json({ user: publicUser(user) });
  } catch (error) {
    console.error('Erro ao consultar sessão:', error);
    return res.status(500).json({ erro: 'Não foi possível consultar a sessão.' });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

app.patch('/api/account/profile', requireAuth, async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = normalizeEmail(req.body.email);
  if (name.length < 2 || name.length > 100) return res.status(400).json({ erro: 'O nome deve ter entre 2 e 100 caracteres.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) return res.status(400).json({ erro: 'Informe um e-mail válido.' });
  try {
    await pool.execute('UPDATE usuario SET nome = ?, nome_completo = ?, email = ? WHERE id = ?', [name, name, email, req.userId]);
    const user = await findUserById(req.userId);
    res.json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ erro: 'Este e-mail já está em uso.' });
    console.error('Erro ao atualizar perfil:', error);
    res.status(500).json({ erro: 'Não foi possível atualizar o perfil.' });
  }
});

app.patch('/api/account/password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 72) {
    return res.status(400).json({ erro: 'Informe a senha atual e uma nova senha entre 8 e 72 caracteres.' });
  }
  try {
    const [rows] = await pool.execute('SELECT senha FROM usuario WHERE id = ? LIMIT 1', [req.userId]);
    if (!rows[0] || !(await bcrypt.compare(currentPassword, rows[0].senha))) return res.status(400).json({ erro: 'A senha atual está incorreta.' });
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = await scrypt(newPassword, salt, 64);
    const hash = `scrypt$${salt}$${derived.toString('hex')}`;
    await pool.execute('UPDATE usuario SET senha = ? WHERE id = ?', [hash, req.userId]);
    res.json({ mensagem: 'Senha alterada com sucesso.' });
  } catch (error) {
    console.error('Erro ao alterar senha:', error);
    res.status(500).json({ erro: 'Não foi possível alterar a senha.' });
  }
});

app.patch('/api/account/settings', requireAuth, async (req, res) => {
  const { darkMode, colorblindMode, fontSize } = req.body;
  const modes = { none: 0, protanopia: 1, deuteranopia: 2, tritanopia: 3 };
  if (typeof darkMode !== 'boolean' || !(colorblindMode in modes) || !Number.isInteger(fontSize) || fontSize < 12 || fontSize > 24) {
    return res.status(400).json({ erro: 'Preferências inválidas.' });
  }
  try {
    await pool.execute(
      'UPDATE usuario SET tema_escuro = ?, tema_acessibilidade = ?, tamanho_fonte = ? WHERE id = ?',
      [darkMode ? 1 : 0, modes[colorblindMode], fontSize, req.userId]
    );
    res.json({ mensagem: 'Preferências salvas.' });
  } catch (error) {
    console.error('Erro ao salvar preferências:', error);
    res.status(500).json({ erro: 'Não foi possível salvar as preferências.' });
  }
});

app.delete('/api/account', requireAuth, async (req, res) => {
  try {
    await pool.execute('DELETE FROM usuario WHERE id = ?', [req.userId]);
    clearSessionCookie(res);
    res.status(204).end();
  } catch (error) {
    console.error('Erro ao excluir conta:', error);
    res.status(500).json({ erro: 'Não foi possível excluir a conta.' });
  }
});

app.use((error, _req, res, _next) => {
  console.error('Erro inesperado na API:', error);
  res.status(500).json({ erro: 'Erro interno do servidor.' });
});

app.listen(PORT, () => console.log(`DreamCloset API disponível na porta ${PORT}`));
