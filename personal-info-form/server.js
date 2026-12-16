const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { Pool } = require("pg");
const path = require("path");

const app = express();
const port = process.env.PORT || 3000;
const adminUser = process.env.ADMIN_USER || "admin";
const adminPassword = process.env.ADMIN_PASSWORD;
const databaseUrl = process.env.DATABASE_URL;

if (!adminPassword || adminPassword.length < 16) {
  throw new Error("Set ADMIN_PASSWORD to a unique value of at least 16 characters.");
}
if (!databaseUrl) throw new Error("DATABASE_URL is required.");

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false
});

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: {
  directives: {
    defaultSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    scriptSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", "data:"],
    connectSrc: ["'self'"]
  }
}}));
app.use(express.json({ limit: "20kb" }));

const submitLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: "draft-7", legacyHeaders: false });
const adminLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false });

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS submissions (
      id BIGSERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      answers JSONB NOT NULL
    )
  `);
}

function requireAdmin(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Basic ")) return unauthorized(res);
  let decoded = "";
  try { decoded = Buffer.from(header.slice(6), "base64").toString("utf8"); } catch { return unauthorized(res); }
  const splitAt = decoded.indexOf(":");
  const user = decoded.slice(0, splitAt);
  const pass = decoded.slice(splitAt + 1);
  if (splitAt < 0 || user !== adminUser || pass !== adminPassword) return unauthorized(res);
  next();
}
function unauthorized(res) {
  res.set("WWW-Authenticate", 'Basic realm="Private responses", charset="UTF-8"');
  return res.status(401).json({ error: "Admin login required." });
}

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.post("/api/submissions", submitLimiter, async (req, res) => {
  const a = req.body || {};
  const fields = ["fullName", "fatherName", "motherName", "dateOfBirth", "mobile", "whatsapp", "email", "address", "education", "introduction"];
  const answers = {};
  for (const field of fields) {
    const value = typeof a[field] === "string" ? a[field].trim() : "";
    if (value.length > 1000) return res.status(400).json({ error: "One of the answers is too long." });
    answers[field] = value;
  }
  if (!answers.fullName || !answers.fatherName || !answers.motherName || !answers.mobile || !answers.address) {
    return res.status(400).json({ error: "Please complete all required fields." });
  }
  if (a.consent !== true) return res.status(400).json({ error: "Consent is required to submit this form." });
  try {
    const result = await pool.query(
      "INSERT INTO submissions (answers) VALUES ($1::jsonb) RETURNING id",
      [JSON.stringify(answers)]
    );
    res.status(201).json({ ok: true, id: result.rows[0].id });
  } catch (err) {
    console.error("Submission save failed:", err.message);
    res.status(500).json({ error: "Could not save your response. Please try again later." });
  }
});

app.get("/api/admin/submissions", adminLimiter, requireAdmin, async (_req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, created_at, answers FROM submissions ORDER BY created_at DESC LIMIT 1000"
    );
    res.json({ submissions: result.rows });
  } catch (err) {
    console.error("Admin fetch failed:", err.message);
    res.status(500).json({ error: "Could not load submissions." });
  }
});

app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));
app.use((_req, res) => res.status(404).send("Not found"));

initDb().then(() => {
  app.listen(port, () => console.log(`Personal information form listening on ${port}`));
}).catch(err => {
  console.error("Database initialization failed:", err.message);
  process.exit(1);
});