-- QueroEstudar - PostgreSQL
-- No pgAdmin, crie/abra o banco "queroestudar" e execute este arquivo nele.
-- Este script nao remove tabelas existentes. Para alteracoes futuras, use migracoes.

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive', 'blocked')),
  email_verified_at TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_status ON users (status);

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  refresh_token_hash CHAR(64) NOT NULL UNIQUE,
  ip_address VARCHAR(45),
  user_agent VARCHAR(255),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_active
  ON user_sessions (user_id, expires_at);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user
  ON password_reset_tokens (user_id);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  sidebar_collapsed BOOLEAN NOT NULL DEFAULT FALSE,
  notes_sort VARCHAR(10) NOT NULL DEFAULT 'recent'
    CHECK (notes_sort IN ('recent', 'oldest', 'title')),
  note_font VARCHAR(10) NOT NULL DEFAULT 'sans'
    CHECK (note_font IN ('sans', 'serif', 'mono', 'rounded', 'hand')),
  note_font_size SMALLINT NOT NULL DEFAULT 16
    CHECK (note_font_size BETWEEN 12 AND 40),
  note_line_spacing NUMERIC(2, 1) NOT NULL DEFAULT 1.7
    CHECK (note_line_spacing IN (1.4, 1.7, 2.0)),
  visible_week_days JSONB,
  remember_last_view BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS disciplines (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  professor VARCHAR(120),
  location VARCHAR(160),
  color CHAR(7) NOT NULL DEFAULT '#E8A45B'
    CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, name),
  UNIQUE (id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_disciplines_user ON disciplines (user_id);

CREATE TABLE IF NOT EXISTS class_schedules (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  discipline_id UUID NOT NULL,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL CHECK (start_time < end_time),
  professor VARCHAR(120),
  location VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (discipline_id, user_id)
    REFERENCES disciplines (id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_schedules_user_day
  ON class_schedules (user_id, day_of_week, start_time);

CREATE OR REPLACE FUNCTION prevent_class_schedule_conflict()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM class_schedules s
    WHERE s.user_id = NEW.user_id
      AND s.day_of_week = NEW.day_of_week
      AND s.start_time < NEW.end_time
      AND NEW.start_time < s.end_time
      AND (TG_OP = 'INSERT' OR s.id <> NEW.id)
  ) THEN
    RAISE EXCEPTION 'Conflito de horário detectado'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_class_schedule_conflict ON class_schedules;
CREATE TRIGGER trg_class_schedule_conflict
BEFORE INSERT OR UPDATE ON class_schedules
FOR EACH ROW EXECUTE FUNCTION prevent_class_schedule_conflict();

CREATE TABLE IF NOT EXISTS event_categories (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name VARCHAR(80) NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_event_categories_order
  ON event_categories (user_id, display_order);

CREATE TABLE IF NOT EXISTS calendar_events (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  discipline_id UUID REFERENCES disciplines (id) ON DELETE SET NULL,
  title VARCHAR(160) NOT NULL,
  event_type VARCHAR(16) NOT NULL DEFAULT 'outro'
    CHECK (event_type IN ('prova', 'trabalho', 'revisao', 'aula', 'outro')),
  event_date DATE NOT NULL,
  event_time TIME,
  end_time TIME,
  all_day BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  color CHAR(7) CHECK (color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$'),
  location VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (end_time IS NULL OR event_time IS NULL OR event_time < end_time)
);

CREATE INDEX IF NOT EXISTS idx_events_user_date
  ON calendar_events (user_id, event_date);
CREATE INDEX IF NOT EXISTS idx_events_discipline
  ON calendar_events (discipline_id);

CREATE TABLE IF NOT EXISTS event_category_map (
  event_id UUID NOT NULL REFERENCES calendar_events (id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES event_categories (id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_event_category_category
  ON event_category_map (category_id);

CREATE TABLE IF NOT EXISTS notes (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  discipline_id UUID REFERENCES disciplines (id) ON DELETE SET NULL,
  title VARCHAR(160) NOT NULL,
  content TEXT NOT NULL,
  strokes JSONB,
  font VARCHAR(10) NOT NULL DEFAULT 'sans'
    CHECK (font IN ('sans', 'serif', 'mono', 'rounded', 'hand')),
  font_size SMALLINT NOT NULL DEFAULT 16 CHECK (font_size BETWEEN 12 AND 40),
  line_spacing NUMERIC(2, 1) NOT NULL DEFAULT 1.7
    CHECK (line_spacing IN (1.4, 1.7, 2.0)),
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notes_user_updated
  ON notes (user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_notes_user_discipline
  ON notes (user_id, discipline_id);
CREATE INDEX IF NOT EXISTS idx_notes_search
  ON notes USING GIN (to_tsvector('portuguese', title || ' ' || content));

CREATE TABLE IF NOT EXISTS note_tags (
  note_id UUID NOT NULL REFERENCES notes (id) ON DELETE CASCADE,
  tag VARCHAR(60) NOT NULL,
  PRIMARY KEY (note_id, tag)
);

CREATE TABLE IF NOT EXISTS study_materials (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  discipline_id UUID REFERENCES disciplines (id) ON DELETE SET NULL,
  title VARCHAR(160) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_extension VARCHAR(10) NOT NULL
    CHECK (file_extension IN ('pdf', 'ppt', 'pptx')),
  file_size BIGINT NOT NULL CHECK (file_size > 0 AND file_size <= 20971520),
  storage_key VARCHAR(500) NOT NULL,
  checksum_sha256 CHAR(64),
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, checksum_sha256)
);

CREATE TABLE IF NOT EXISTS study_material_files (
  material_id UUID PRIMARY KEY REFERENCES study_materials (id) ON DELETE CASCADE,
  content BYTEA NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_materials_user_added
  ON study_materials (user_id, added_at);
CREATE INDEX IF NOT EXISTS idx_materials_user_discipline
  ON study_materials (user_id, discipline_id);

CREATE TABLE IF NOT EXISTS study_material_tags (
  material_id UUID NOT NULL REFERENCES study_materials (id) ON DELETE CASCADE,
  tag VARCHAR(60) NOT NULL,
  PRIMARY KEY (material_id, tag)
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  notification_type VARCHAR(10) NOT NULL
    CHECK (notification_type IN ('event', 'class', 'material', 'system')),
  title VARCHAR(160) NOT NULL,
  message VARCHAR(500),
  link VARCHAR(255),
  reference_id UUID,
  scheduled_for TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON notifications (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_schedule
  ON notifications (scheduled_for, sent_at);

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id UUID NOT NULL REFERENCES notifications (id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id, user_id)
);

CREATE OR REPLACE VIEW vw_agenda_academica AS
SELECT
  e.id AS agenda_id,
  e.user_id,
  e.title,
  e.event_type AS agenda_type,
  e.event_date AS agenda_date,
  e.event_time AS agenda_start,
  e.end_time AS agenda_end,
  e.location,
  e.notes
FROM calendar_events e
UNION ALL
SELECT
  s.id AS agenda_id,
  s.user_id,
  d.name AS title,
  'aula'::VARCHAR(16) AS agenda_type,
  NULL::DATE AS agenda_date,
  s.start_time AS agenda_start,
  s.end_time AS agenda_end,
  COALESCE(s.location, d.location) AS location,
  NULL::TEXT AS notes
FROM class_schedules s
JOIN disciplines d ON d.id = s.discipline_id;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_user_preferences_updated_at ON user_preferences;
CREATE TRIGGER trg_user_preferences_updated_at
BEFORE UPDATE ON user_preferences
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_disciplines_updated_at ON disciplines;
CREATE TRIGGER trg_disciplines_updated_at
BEFORE UPDATE ON disciplines
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_class_schedules_updated_at ON class_schedules;
CREATE TRIGGER trg_class_schedules_updated_at
BEFORE UPDATE ON class_schedules
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_calendar_events_updated_at ON calendar_events;
CREATE TRIGGER trg_calendar_events_updated_at
BEFORE UPDATE ON calendar_events
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_notes_updated_at ON notes;
CREATE TRIGGER trg_notes_updated_at
BEFORE UPDATE ON notes
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_study_materials_updated_at ON study_materials;
CREATE TRIGGER trg_study_materials_updated_at
BEFORE UPDATE ON study_materials
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
