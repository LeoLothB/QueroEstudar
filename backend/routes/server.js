const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const database = require("./db");
const app = express();

app.use(cors());
app.use(express.json({ limit: "25mb" }));

function requireAuth(request, response, next) {
  const authorization = request.headers.authorization;
  if (!authorization || !authorization.startsWith("Bearer ")) {
    return response.status(401).json({ message: "Autenticação necessária." });
  }

  try {
    const payload = jwt.verify(authorization.slice(7), process.env.JWT_SECRET);
    request.userId = payload.userId;
    return next();
  } catch {
    return response.status(401).json({ message: "Sessão inválida ou expirada." });
  }
}

const projectRoot = path.resolve(__dirname, "../..");
app.use(express.static(projectRoot));
app.get("/", (request, response) => {
  response.sendFile(path.join(projectRoot, "login.html"));
});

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

app.get("/api/me", requireAuth, async (request, response) => {
  const result = await database.query(
    "SELECT id, full_name AS nome, email FROM users WHERE id = $1",
    [request.userId]
  );
  if (result.rowCount === 0) {
    return response.status(404).json({ message: "Usuário não encontrado." });
  }
  response.json(result.rows[0]);
});

app.get("/api/disciplinas", requireAuth, async (request, response) => {
  const result = await database.query(
    "SELECT id, name, professor, location, color FROM disciplines WHERE user_id = $1 ORDER BY name",
    [request.userId]
  );
  response.json(result.rows);
});

app.post("/api/disciplinas", requireAuth, async (request, response) => {
  const { name, professor = "", location = "", color = "#E8A45B" } = request.body || {};
  if (!name || typeof name !== "string") {
    return response.status(400).json({ message: "Informe o nome da disciplina." });
  }
  const result = await database.query(
    `INSERT INTO disciplines (id, user_id, name, professor, location, color)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, name, professor, location, color`,
    [crypto.randomUUID(), request.userId, name.trim(), professor, location, color]
  );
  response.status(201).json(result.rows[0]);
});

app.put("/api/disciplinas/:id", requireAuth, async (request, response) => {
  const { name, professor = "", location = "", color = "#E8A45B" } = request.body || {};
  const result = await database.query(
    `UPDATE disciplines SET name = $1, professor = $2, location = $3, color = $4, updated_at = CURRENT_TIMESTAMP
     WHERE id = $5 AND user_id = $6
     RETURNING id, name, professor, location, color`,
    [name, professor, location, color, request.params.id, request.userId]
  );
  if (result.rowCount === 0) return response.status(404).json({ message: "Disciplina não encontrada." });
  response.json(result.rows[0]);
});

app.delete("/api/disciplinas/:id", requireAuth, async (request, response) => {
  const result = await database.query(
    "DELETE FROM disciplines WHERE id = $1 AND user_id = $2",
    [request.params.id, request.userId]
  );
  if (result.rowCount === 0) return response.status(404).json({ message: "Disciplina não encontrada." });
  response.status(204).send();
});

app.get("/api/horarios", requireAuth, async (request, response) => {
  const result = await database.query(
    `SELECT id, discipline_id, day_of_week AS day, start_time AS start, end_time AS end,
            professor, location
     FROM class_schedules WHERE user_id = $1 ORDER BY day_of_week, start_time`,
    [request.userId]
  );
  response.json(result.rows);
});

app.post("/api/horarios", requireAuth, async (request, response) => {
  const { disciplineId, day, start, end } = request.body || {};
  if (!disciplineId || !Number.isInteger(day) || !start || !end) {
    return response.status(400).json({ message: "Dados do horário incompletos." });
  }
  const result = await database.query(
    `INSERT INTO class_schedules (id, user_id, discipline_id, day_of_week, start_time, end_time)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, discipline_id, day_of_week AS day, start_time AS start, end_time AS end`,
    [crypto.randomUUID(), request.userId, disciplineId, day, start, end]
  );
  response.status(201).json(result.rows[0]);
});

app.delete("/api/horarios/:id", requireAuth, async (request, response) => {
  const result = await database.query(
    "DELETE FROM class_schedules WHERE id = $1 AND user_id = $2",
    [request.params.id, request.userId]
  );
  if (result.rowCount === 0) return response.status(404).json({ message: "Horário não encontrado." });
  response.status(204).send();
});

app.get("/api/categorias", requireAuth, async (request, response) => {
  const result = await database.query(
    "SELECT id, name, display_order AS \"order\" FROM event_categories WHERE user_id = $1 ORDER BY display_order",
    [request.userId]
  );
  response.json(result.rows);
});

app.post("/api/categorias", requireAuth, async (request, response) => {
  const { name } = request.body || {};
  if (!name) return response.status(400).json({ message: "Informe o nome da categoria." });
  const orderResult = await database.query(
    "SELECT COALESCE(MAX(display_order), -1) + 1 AS next_order FROM event_categories WHERE user_id = $1",
    [request.userId]
  );
  const result = await database.query(
    `INSERT INTO event_categories (id, user_id, name, display_order)
     VALUES ($1, $2, $3, $4) RETURNING id, name, display_order AS "order"`,
    [crypto.randomUUID(), request.userId, name.trim(), orderResult.rows[0].next_order]
  );
  response.status(201).json(result.rows[0]);
});

app.delete("/api/categorias/:id", requireAuth, async (request, response) => {
  const result = await database.query(
    "DELETE FROM event_categories WHERE id = $1 AND user_id = $2",
    [request.params.id, request.userId]
  );
  if (result.rowCount === 0) return response.status(404).json({ message: "Categoria não encontrada." });
  response.status(204).send();
});

app.get("/api/eventos", requireAuth, async (request, response) => {
  const result = await database.query(
    `SELECT e.id, e.title, e.event_type, e.event_date AS date, e.event_time AS time,
            e.end_time AS end_time, e.notes, e.color, e.location,
            COALESCE(array_agg(m.category_id) FILTER (WHERE m.category_id IS NOT NULL), '{}') AS category_ids
     FROM calendar_events e
     LEFT JOIN event_category_map m ON m.event_id = e.id
     WHERE e.user_id = $1
     GROUP BY e.id ORDER BY e.event_date, e.event_time`,
    [request.userId]
  );
  response.json(result.rows);
});

app.post("/api/eventos", requireAuth, async (request, response) => {
  const event = request.body || {};
  if (!event.title || !event.date) {
    return response.status(400).json({ message: "Título e data são obrigatórios." });
  }
  const id = crypto.randomUUID();
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO calendar_events
       (id, user_id, discipline_id, title, event_type, event_date, event_time, end_time, all_day, notes, color, location)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [id, request.userId, event.disciplineId || null, event.title, event.eventType || "outro",
       event.date, event.time || null, event.endTime || null, Boolean(event.allDay), event.notes || "",
       event.color || null, event.location || null]
    );
    for (const categoryId of event.categoryIds || []) {
      await client.query(
        "INSERT INTO event_category_map (event_id, category_id) VALUES ($1,$2)",
        [id, categoryId]
      );
    }
    await client.query("COMMIT");
    response.status(201).json({ id, ...event });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

app.delete("/api/eventos/:id", requireAuth, async (request, response) => {
  const result = await database.query(
    "DELETE FROM calendar_events WHERE id = $1 AND user_id = $2",
    [request.params.id, request.userId]
  );
  if (result.rowCount === 0) return response.status(404).json({ message: "Evento não encontrado." });
  response.status(204).send();
});

app.get("/api/anotacoes", requireAuth, async (request, response) => {
  const result = await database.query(
    `SELECT id, discipline_id, title, content, strokes, font, font_size, line_spacing,
            is_favorite, is_archived, created_at, updated_at
     FROM notes WHERE user_id = $1 ORDER BY updated_at DESC`,
    [request.userId]
  );
  response.json(result.rows);
});

app.post("/api/anotacoes", requireAuth, async (request, response) => {
  const note = request.body || {};
  if (!note.title || !note.content) {
    return response.status(400).json({ message: "Título e conteúdo são obrigatórios." });
  }
  const id = crypto.randomUUID();
  const result = await database.query(
    `INSERT INTO notes (id, user_id, discipline_id, title, content, strokes, font, font_size, line_spacing)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING id, discipline_id, title, content, strokes, font, font_size, line_spacing, created_at, updated_at`,
    [id, request.userId, note.disciplineId || null, note.title, note.content,
     note.strokes || null, note.font || "sans", note.fontSize || 16, note.lineSpacing || 1.7]
  );
  response.status(201).json(result.rows[0]);
});

app.put("/api/anotacoes/:id", requireAuth, async (request, response) => {
  const note = request.body || {};
  const result = await database.query(
    `UPDATE notes SET discipline_id=$1, title=$2, content=$3, strokes=$4, font=$5,
     font_size=$6, line_spacing=$7, updated_at=CURRENT_TIMESTAMP
     WHERE id=$8 AND user_id=$9
     RETURNING id, discipline_id, title, content, strokes, font, font_size, line_spacing, created_at, updated_at`,
    [note.disciplineId || null, note.title, note.content, note.strokes || null,
     note.font || "sans", note.fontSize || 16, note.lineSpacing || 1.7,
     request.params.id, request.userId]
  );
  if (result.rowCount === 0) return response.status(404).json({ message: "Anotação não encontrada." });
  response.json(result.rows[0]);
});

app.delete("/api/anotacoes/:id", requireAuth, async (request, response) => {
  const result = await database.query(
    "DELETE FROM notes WHERE id = $1 AND user_id = $2",
    [request.params.id, request.userId]
  );
  if (result.rowCount === 0) return response.status(404).json({ message: "Anotação não encontrada." });
  response.status(204).send();
});

app.get("/api/preferencias", requireAuth, async (request, response) => {
  const result = await database.query(
    "SELECT * FROM user_preferences WHERE user_id = $1",
    [request.userId]
  );
  response.json(result.rows[0] || {});
});

app.put("/api/preferencias", requireAuth, async (request, response) => {
  const preferences = request.body || {};
  const result = await database.query(
    `INSERT INTO user_preferences
     (user_id, sidebar_collapsed, notes_sort, note_font, note_font_size, note_line_spacing,
      visible_week_days, remember_last_view)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (user_id) DO UPDATE SET
       sidebar_collapsed=EXCLUDED.sidebar_collapsed, notes_sort=EXCLUDED.notes_sort,
       note_font=EXCLUDED.note_font, note_font_size=EXCLUDED.note_font_size,
       note_line_spacing=EXCLUDED.note_line_spacing, visible_week_days=EXCLUDED.visible_week_days,
       remember_last_view=EXCLUDED.remember_last_view, updated_at=CURRENT_TIMESTAMP
     RETURNING *`,
    [request.userId, Boolean(preferences.sidebarCollapsed), preferences.notesSort || "recent",
     preferences.noteFont || "sans", preferences.noteFontSize || 16,
     preferences.noteLineSpacing || 1.7, JSON.stringify(preferences.visibleWeekDays || []),
     preferences.rememberLastView !== false]
  );
  response.json(result.rows[0]);
});

app.get("/api/materiais", requireAuth, async (request, response) => {
  const result = await database.query(
    `SELECT id, discipline_id, title, original_name, mime_type, file_extension,
            file_size, storage_key, is_public, added_at, updated_at
     FROM study_materials WHERE user_id = $1 ORDER BY added_at DESC`,
    [request.userId]
  );
  response.json(result.rows);
});

app.get("/api/materiais/:id/arquivo", requireAuth, async (request, response) => {
  const result = await database.query(
    `SELECT m.original_name, m.mime_type, f.content
     FROM study_materials m
     JOIN study_material_files f ON f.material_id=m.id
     WHERE m.id=$1 AND m.user_id=$2`,
    [request.params.id, request.userId]
  );
  if (result.rowCount === 0 || !result.rows[0].content) {
    return response.status(404).json({ message: "Arquivo não encontrado." });
  }
  response.type(result.rows[0].mime_type);
  response.set("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(result.rows[0].original_name)}`);
  response.send(result.rows[0].content);
});

app.post("/api/materiais", requireAuth, express.raw({ type: "application/octet-stream", limit: "20mb" }), async (request, response) => {
  const decodeHeader = (value) => {
    try { return decodeURIComponent(value || ""); } catch { return ""; }
  };
  const title = decodeHeader(request.get("X-Material-Title"));
  const originalName = decodeHeader(request.get("X-Material-Name"));
  const mimeType = request.get("X-Material-Type") || "application/octet-stream";
  const disciplineId = request.get("X-Material-Discipline") || null;
  const content = request.body;
  if (!title || !originalName || !Buffer.isBuffer(content) || content.length === 0) {
    return response.status(400).json({ message: "Dados do material incompletos." });
  }
  const extension = originalName.split(".").pop().toLowerCase();
  if (!["pdf", "ppt", "pptx"].includes(extension)) {
    return response.status(400).json({ message: "Formato de arquivo não suportado." });
  }
  if (content.length > 20 * 1024 * 1024) {
    return response.status(413).json({ message: "O arquivo excede o limite de 20 MB." });
  }
  const id = crypto.randomUUID();
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO study_materials
       (id, user_id, discipline_id, title, original_name, mime_type, file_extension,
        file_size, storage_key, checksum_sha256)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING id, discipline_id, title, original_name, mime_type, file_extension,
                 file_size, storage_key, added_at, updated_at`,
      [id, request.userId, disciplineId, title, originalName, mimeType, extension,
       content.length, `postgres/${id}`, crypto.createHash("sha256").update(content).digest("hex")]
    );
    await client.query(
      "INSERT INTO study_material_files (material_id, content) VALUES ($1,$2)",
      [id, content]
    );
    await client.query("COMMIT");
    response.status(201).json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

app.put("/api/materiais/:id", requireAuth, async (request, response) => {
  const material = request.body || {};
  const result = await database.query(
    `UPDATE study_materials SET discipline_id=$1, title=$2, updated_at=CURRENT_TIMESTAMP
     WHERE id=$3 AND user_id=$4
     RETURNING id, discipline_id, title, original_name, mime_type, file_extension,
               file_size, storage_key, added_at, updated_at`,
    [material.disciplineId || null, material.title, request.params.id, request.userId]
  );
  if (result.rowCount === 0) return response.status(404).json({ message: "Material não encontrado." });
  response.json(result.rows[0]);
});

app.delete("/api/materiais/:id", requireAuth, async (request, response) => {
  const result = await database.query(
    "DELETE FROM study_materials WHERE id = $1 AND user_id = $2",
    [request.params.id, request.userId]
  );
  if (result.rowCount === 0) return response.status(404).json({ message: "Material não encontrado." });
  response.status(204).send();
});

app.get("/api/notificacoes", requireAuth, async (request, response) => {
  const result = await database.query(
    `SELECT n.*, COALESCE(r.read_at IS NOT NULL, false) AS read
     FROM notifications n
     LEFT JOIN notification_reads r ON r.notification_id=n.id AND r.user_id=$1
     WHERE n.user_id=$1 ORDER BY n.created_at DESC LIMIT 100`,
    [request.userId]
  );
  response.json(result.rows);
});

app.post("/api/notificacoes/:id/lida", requireAuth, async (request, response) => {
  await database.query(
    `INSERT INTO notification_reads (notification_id, user_id)
     VALUES ($1,$2) ON CONFLICT DO NOTHING`,
    [request.params.id, request.userId]
  );
  response.status(204).send();
});

app.post("/api/sync/academico", requireAuth, async (request, response) => {
  const payload = request.body || {};
  const client = await database.connect();
  try {
    await client.query("BEGIN");

    if (Array.isArray(payload.disciplinas)) {
      for (const item of payload.disciplinas) {
        await client.query(
          `INSERT INTO disciplines (id,user_id,name,professor,location,color)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, professor=EXCLUDED.professor,
             location=EXCLUDED.location, color=EXCLUDED.color
           WHERE disciplines.user_id=EXCLUDED.user_id`,
          [item.id || crypto.randomUUID(), request.userId, item.name, item.professor || "",
           item.location || "", item.color || "#E8A45B"]
        );
      }
    }

    if (Array.isArray(payload.horarios)) {
      await client.query("DELETE FROM class_schedules WHERE user_id=$1", [request.userId]);
      for (const item of payload.horarios) {
        await client.query(
          `INSERT INTO class_schedules (id,user_id,discipline_id,day_of_week,start_time,end_time)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [item.id || crypto.randomUUID(), request.userId, item.disciplineId,
           item.day, item.start, item.end]
        );
      }
      if (Array.isArray(payload.disciplinas)) {
        const disciplineIds = payload.disciplinas.map((item) => item.id);
        await client.query(
          "DELETE FROM disciplines WHERE user_id=$1 AND NOT (id = ANY($2::uuid[]))",
          [request.userId, disciplineIds]
        );
      }
    }

    if (Array.isArray(payload.categorias)) {
      for (const [order, item] of payload.categorias.entries()) {
        await client.query(
          `INSERT INTO event_categories (id,user_id,name,display_order) VALUES ($1,$2,$3,$4)
           ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, display_order=EXCLUDED.display_order`,
          [item.id || crypto.randomUUID(), request.userId, item.name, order]
        );
      }
    }

    if (Array.isArray(payload.eventos)) {
      await client.query("DELETE FROM calendar_events WHERE user_id=$1", [request.userId]);
      for (const item of payload.eventos) {
        const id = item.id || crypto.randomUUID();
        await client.query(
          `INSERT INTO calendar_events
           (id,user_id,discipline_id,title,event_type,event_date,event_time,end_time,all_day,notes,color,location)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [id, request.userId, item.disciplineId || null, item.title, item.eventType || "outro",
           item.date, item.time || null, item.endTime || null, Boolean(item.allDay),
           item.notes || "", item.color || null, item.location || null]
        );
        for (const categoryId of item.categoryIds || []) {
          await client.query(
            "INSERT INTO event_category_map (event_id,category_id) VALUES ($1,$2)",
            [id, categoryId]
          );
        }
      }
    }

    if (Array.isArray(payload.categorias) && Array.isArray(payload.eventos)) {
      await client.query(
        "DELETE FROM event_categories WHERE user_id=$1 AND NOT (id = ANY($2::uuid[]))",
        [request.userId, payload.categorias.map((item) => item.id)]
      );
    }

    if (Array.isArray(payload.anotacoes)) {
      for (const item of payload.anotacoes) {
        await client.query(
          `INSERT INTO notes (id,user_id,discipline_id,title,content,strokes,font,font_size,line_spacing,
                              is_favorite,is_archived,created_at,updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
           ON CONFLICT (id) DO UPDATE SET discipline_id=EXCLUDED.discipline_id,
             title=EXCLUDED.title, content=EXCLUDED.content, strokes=EXCLUDED.strokes,
             font=EXCLUDED.font, font_size=EXCLUDED.font_size, line_spacing=EXCLUDED.line_spacing,
             is_favorite=EXCLUDED.is_favorite, is_archived=EXCLUDED.is_archived,
             updated_at=EXCLUDED.updated_at
           WHERE notes.user_id=EXCLUDED.user_id`,
          [item.id || crypto.randomUUID(), request.userId, item.disciplineId || null,
           item.title, item.content, item.strokes ? JSON.stringify(item.strokes) : null,
           item.format?.font || "sans", item.format?.size || 16, item.format?.spacing || 1.7,
           Boolean(item.favorite), Boolean(item.archived), item.createdAt || new Date(), item.updatedAt || new Date()] 
        );
      }
      await client.query(
        "DELETE FROM notes WHERE user_id=$1 AND NOT (id = ANY($2::uuid[]))",
        [request.userId, payload.anotacoes.map((item) => item.id)]
      );
    }

    await client.query("COMMIT");
    response.json({ synchronized: true });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

app.get("/api/sync/academico", requireAuth, async (request, response) => {
  const [disciplinas, horarios, categorias, eventos, anotacoes] = await Promise.all([
    database.query("SELECT id,name,professor,location,color FROM disciplines WHERE user_id=$1", [request.userId]),
    database.query("SELECT id,discipline_id AS \"disciplineId\",day_of_week AS day,start_time AS start,end_time AS end FROM class_schedules WHERE user_id=$1", [request.userId]),
    database.query("SELECT id,name,display_order AS \"order\" FROM event_categories WHERE user_id=$1 ORDER BY display_order", [request.userId]),
    database.query(`SELECT e.id,e.discipline_id AS \"disciplineId\",e.title,e.event_type AS \"eventType\",e.event_date AS date,e.event_time AS time,e.end_time AS \"endTime\",e.all_day AS \"allDay\",e.notes,e.color,e.location,
      COALESCE(array_agg(m.category_id) FILTER (WHERE m.category_id IS NOT NULL), '{}') AS \"categoryIds\"
      FROM calendar_events e LEFT JOIN event_category_map m ON m.event_id=e.id
      WHERE e.user_id=$1 GROUP BY e.id ORDER BY e.event_date,e.event_time`, [request.userId]),
    database.query("SELECT id,discipline_id AS \"disciplineId\",title,content,strokes,font,font_size,line_spacing,is_favorite AS favorite,is_archived AS archived,created_at AS \"createdAt\",updated_at AS \"updatedAt\" FROM notes WHERE user_id=$1", [request.userId])
  ]);
  response.json({
    disciplinas: disciplinas.rows,
    horarios: horarios.rows,
    categorias: categorias.rows,
    eventos: eventos.rows,
    anotacoes: anotacoes.rows
  });
});

async function startServer() {
  await database.query("SELECT 1");
  await database.query(`
    CREATE TABLE IF NOT EXISTS study_material_files (
      material_id UUID PRIMARY KEY REFERENCES study_materials (id) ON DELETE CASCADE,
      content BYTEA NOT NULL
    )
  `);
  const port = Number(process.env.PORT || 3000);

  app.listen(port, () => {
    console.log(`API disponível em http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer().catch(async (error) => {
    console.error("Não foi possível iniciar a API ou conectar ao PostgreSQL:", error);
    await database.end();
    process.exitCode = 1;
  });
}

module.exports = app;
