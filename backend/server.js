
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");

// Cria a aplicação Express
const app = express();

// Permite que o frontend faça requisições à API
app.use(cors({ origin: "http://localhost:5173" }));

// Permite receber dados em formato JSON
app.use(express.json());

// Cria o pool de conexões com o MySQL
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10
});

// Rota GET: consulta e retorna os cursos cadastrados
app.get("/api/cursos", async (req, res) => {
  try {
    const [linhas] = await pool.execute(
      "SELECT id, nome, area, descricao FROM cursos ORDER BY id DESC"
    );

    res.json(linhas);
  } catch (erro) {
    console.error(erro);
    res.status(500).json({
      erro: "Falha ao consultar cursos."
    });
  }
});

// Rota POST: recebe e salva um novo curso
app.post("/api/cursos", async (req, res) => {
  const { nome, area, descricao = "" } = req.body;

  // Valida os dados recebidos
  if (
    typeof nome !== "string" ||
    nome.trim().length < 3 ||
    typeof area !== "string" ||
    !area.trim() ||
    typeof descricao !== "string" ||
    nome.length > 120 ||
    area.length > 80
  ) {
    return res.status(400).json({
      erro: "Dados inválidos."
    });
  }

  try {
    const [resultado] = await pool.execute(
      "INSERT INTO cursos (nome, area, descricao) VALUES (?, ?, ?)",
      [nome.trim(), area.trim(), descricao.trim()]
    );

    res.status(201).json({
      id: resultado.insertId,
      nome: nome.trim(),
      area: area.trim(),
      descricao: descricao.trim()
    });
  } catch (erro) {
    console.error(erro);
    res.status(500).json({
      erro: "Falha ao salvar curso."
    });
  }
});

// Inicia o servidor
const porta = Number(process.env.PORT || 3001);

app.listen(porta, () => {
  console.log(`API disponível em http://localhost:${porta}`);
});
