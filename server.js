require("dotenv").config();
const bcrypt = require("bcrypt");
const express = require("express");
const app = express();
app.use(express.json());

console.log("🚀 servidor iniciou");

const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

console.log("🔥 tentando conectar...");

// TESTE BANCO
pool.query("SELECT current_database()", (err, res) => {
  if (err) return console.log("❌ erro banco:", err);
  console.log("📦 Banco da API:", res.rows);
});

pool.query("SELECT NOW()", (err, res) => {
  if (err) {
    console.log("❌ Erro ao conectar:", err);
  } else {
    console.log("✅ Conectado:", res.rows);
  }
});


// ======================
// LOGIN
// ======================
app.post("/login", async (req, res) => {
  const { email, senha } = req.body;

  try {
    if (!email || !senha) {
      return res.status(400).json({ error: "Email e senha obrigatórios" });
    }

    const result = await pool.query(
      "SELECT * FROM usuarios WHERE email = $1",
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: "Usuário não encontrado" });
    }

    const usuario = result.rows[0];

    const senhaValida = await bcrypt.compare(senha, usuario.senha);

    if (!senhaValida) {
      return res.status(400).json({ error: "Senha inválida" });
    }

    // remove senha antes de retornar
    delete usuario.senha;

    res.json(usuario);

  } catch (err) {
    console.log("Erro LOGIN:", err);
    res.status(500).json({
      error: "Erro ao fazer login",
      detalhe: err.message
    });
  }
});


// ======================
// USUÁRIOS
// ======================
app.post("/usuarios", async (req, res) => {
  const { nome, email, senha } = req.body;

  try {
    const senhaHash = await bcrypt.hash(senha, 10);

    const result = await pool.query(
      "INSERT INTO usuarios (nome, email, senha) VALUES ($1, $2, $3) RETURNING id, nome, email, admin",
      [nome, email, senhaHash]
    );

    res.json(result.rows[0]);

  } catch (err) {
    res.status(500).json({
      error: "Erro ao criar o usuário!",
      detalhe: err.message
    });
  }
});


// ======================
// CHAMADOS
// ======================
app.post("/chamados", async (req, res) => {
  const { titulo, descricao, usuario_id } = req.body;

  try {
    const result = await pool.query(
      "INSERT INTO chamados (titulo, descricao, usuario_id) VALUES ($1, $2, $3) RETURNING *",
      [titulo, descricao, usuario_id]
    );

    res.json(result.rows[0]);

  } catch (err) {
    console.log("💥 ERRO CHAMADO:", err);
    res.status(500).json({
      error: "Erro ao criar chamado",
      detalhe: err.message
    });
  }
});


// ======================
// LISTAR CHAMADOS
// ======================

app.get("/chamados", async (req, res) => {
    const { usuario_id } = req.query;

  try {
    const userResult = await pool.query(
        "SELECT * FROM usuarios WHERE id = $1",
        [usuario_id]
    );

    if (userResult.rows.length === 0 ){
        return res.status(400).json({error: "Usuário não encontrado"})
    }

    const usuario = userResult.rows[0];

    let result;
    if(usuario.admin){
        result = await pool.query(`
            SELECT chamados.*, usuarios.nome AS usuarios
            FROM chamados
            JOIN usuarios ON chamados.usuario_id = usuarios.id    
            `);
    }else{
        result = await pool.query(`
            SELECT chamados.*, usuarios.nome AS usuarios
            FROM chamados
            JOIN usuarios ON chamados.usuario_id = usuarios.id
            WHERE chamados.usuario_id = $1
            `, [usuario_id]);
    }


    res.json(result.rows);

  } catch (err) {
    res.status(500).json({ 
        error: "Erro ao listar chamados",
        detalhe: err.message
     });
  }
});


// ======================
// CHAMADO POR ID
// ======================
app.get("/chamados/:id", async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(`
      SELECT
        chamados.*,
        usuarios.nome AS usuario
      FROM chamados
      JOIN usuarios ON chamados.usuario_id = usuarios.id
      WHERE chamados.id = $1
    `, [id]);

    res.json(result.rows[0]);

  } catch (err) {
    res.status(500).json({ error: "Erro ao buscar chamado!" });
  }
});



// ======================
// ATUALIZAR STATUS
// ======================
app.put("/chamados/:id/status", async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  try {
    const result = await pool.query(
      "UPDATE chamados SET status = $1 WHERE id = $2 RETURNING *",
      [status, id]
    );

    // 🔔 NOTIFICAÇÃO ADICIONADA (sem mudar sua lógica)
    const chamado = await pool.query(
      "SELECT usuario_id FROM chamados WHERE id = $1",
      [id]
    );

    await pool.query(
      "INSERT INTO notificacoes (usuario_id, mensagem) VALUES ($1, $2)",
      [
        chamado.rows[0].usuario_id,
        `Seu chamado #${id} mudou para: ${status}`
      ]
    );

    res.json(result.rows[0]);

  } catch (err) {
    res.status(500).json({ error: "Erro ao atualizar!" });
  }
});


// ======================
// NOTIFICAÇÃO DE ESTADO DO CHAMADO
// ======================
app.get("/notificacoes/:usuario_id", async (req, res) => {
  const { usuario_id } = req.params;

  const result = await pool.query(
    "SELECT * FROM notificacoes WHERE usuario_id = $1 ORDER BY criado_em DESC",
    [usuario_id]
  );

  res.json(result.rows);
});



// ======================
// DELETE CHAMADO
// ======================
app.delete("/chamados/:id", async (req, res) => {
  const { id } = req.params;

  try {
    await pool.query("DELETE FROM chamados WHERE id = $1", [id]);

    res.json({ message: "Chamado deletado" });

  } catch (err) {
    res.status(500).json({ error: "Erro ao deletar chamado" });
  }
});


// ======================
// SERVER
// ======================
app.listen(3000, () => {
  console.log("🚀 Servidor rodando na porta 3000");
});