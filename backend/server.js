require("dotenv").config();

const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");

const app = express();

app.use(cors({
  origin: "http://localhost:5173"
}));

app.use(express.json());

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10
});

// ROTA GET: consultar cursos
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

// ROTA POST: cadastrar cursos
app.post("/api/cursos", async (req, res) => {
  const {
    nome,
    area,
    descricao = ""
  } = req.body;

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
      [
        nome.trim(),
        area.trim(),
        descricao.trim()
      ]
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

// INICIAR SERVIDOR
const porta = Number(process.env.PORT || 3001);

app.listen(porta, () => {
  console.log(`API disponível em http://localhost:${porta}`);
});