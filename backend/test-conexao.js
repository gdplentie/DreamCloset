require("dotenv").config();

const mysql = require("mysql2/promise");

async function testarConexao() {
  let conexao;

  try {
    conexao = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME
    });

    const [informacoes] = await conexao.query(
      "SELECT DATABASE() AS banco, CURRENT_USER() AS usuario"
    );

    const [tabelas] = await conexao.query(
      "SHOW TABLES"
    );

    const [colunas] = await conexao.query(
      "DESCRIBE usuario"
    );

    console.log("Conexão realizada!");
    console.log("Banco e usuário:", informacoes[0]);
    console.log("Tabelas encontradas:", tabelas);
    console.log("Estrutura da tabela usuario:");
    console.table(colunas);

  } catch (erro) {
    console.error("Erro na conexão:", erro.code);
    console.error(erro.message);

  } finally {
    if (conexao) {
      await conexao.end();
    }
  }
}

testarConexao();