const path = require("node:path");
const { Pool } = require("pg");

require("dotenv").config({ path: path.resolve(__dirname, ".env") });

const requiredEnvironment = [
  "DB_HOST",
  "DB_USER",
  "DB_PASSWORD",
  "DB_NAME",
  "JWT_SECRET"
];

const missingEnvironment = requiredEnvironment.filter(
  (key) => !process.env[key]
);

if (missingEnvironment.length > 0) {
  throw new Error(
    `Variáveis ausentes em backend/routes/.env: ${missingEnvironment.join(", ")}`
  );
}

const database = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || "queroestudar",
  password: process.env.DB_PASSWORD || "alunoifrn",
  database: process.env.DB_NAME || "queroestudar",
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

module.exports = database;
