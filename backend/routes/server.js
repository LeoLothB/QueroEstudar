const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

require("dotenv").config({ path: path.resolve(__dirname, ".env") });

const database = require("./db");
const app = express();

app.use(cors());
app.use(express.json());

app.get("/api/health", async (request, response) => {
  try {
    await database.query("SELECT 1");
    response.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("Falha ao verificar o PostgreSQL:", error);
    response.status(503).json({
      status: "error",
      database: "unavailable"
    });
  }
});

app.post("/api/auth/cadastro", async (request, response) => {
  const { nome, email, senha } = request.body || {};

  if (
    typeof nome !== "string" ||
    typeof email !== "string" ||
    typeof senha !== "string" ||
    !nome.trim() ||
    !email.trim() ||
    !senha
  ) {
    return response.status(400).json({
      message: "Preencha todos os campos obrigatórios."
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const existing = await database.query(
      "SELECT id FROM users WHERE email = $1",
      [normalizedEmail]
    );

    if (existing.rowCount > 0) {
      return response.status(409).json({
        message: "E-mail já cadastrado."
      });
    }

    const passwordHash = await bcrypt.hash(senha, 12);
    const id = crypto.randomUUID();

    await database.query(
      `INSERT INTO users (id, full_name, email, password_hash)
       VALUES ($1, $2, $3, $4)`,
      [id, nome.trim(), normalizedEmail, passwordHash]
    );

    return response.status(201).json({
      message: "Cadastro realizado com sucesso."
    });
  } catch (error) {
    if (error.code === "23505") {
      return response.status(409).json({
        message: "E-mail já cadastrado."
      });
    }

    console.error("Erro no cadastro:", error);
    return response.status(500).json({
      message: "Não foi possível realizar o cadastro."
    });
  }
});

app.post("/api/auth/login", async (request, response) => {
  const { email, senha } = request.body || {};

  if (
    typeof email !== "string" ||
    typeof senha !== "string" ||
    !email.trim() ||
    !senha
  ) {
    return response.status(400).json({
      message: "Informe o e-mail e a senha."
    });
  }

  try {
    const result = await database.query(
      `SELECT id, full_name, password_hash
       FROM users
       WHERE email = $1 AND status = 'active'`,
      [email.trim().toLowerCase()]
    );

    if (result.rowCount === 0) {
      return response.status(401).json({
        message: "Usuário/senha incorreto."
      });
    }

    const user = result.rows[0];
    const passwordCorrect = await bcrypt.compare(senha, user.password_hash);

    if (!passwordCorrect) {
      return response.status(401).json({
        message: "Usuário/senha incorreto."
      });
    }

    await database.query(
      "UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1",
      [user.id]
    );

    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );

    return response.json({
      token,
      user: {
        id: user.id,
        nome: user.full_name
      }
    });
  } catch (error) {
    console.error("Erro no login:", error);
    return response.status(500).json({
      message: "Não foi possível realizar o login."
    });
  }
});

async function startServer() {
  await database.query("SELECT 1");
  const port = Number(process.env.PORT || 3000);

  app.listen(port, () => {
    console.log(`API disponível em http://localhost:${port}`);
  });
}

startServer().catch(async (error) => {
  console.error("Não foi possível iniciar a API ou conectar ao PostgreSQL:", error);
  await database.end();
  process.exitCode = 1;
});
