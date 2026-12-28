CREATE TABLE IF NOT EXISTS storage_objects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  uploaded_by UUID,
  object_key TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL CHECK (char_length(filename) BETWEEN 1 AND 255),
  content_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS storage_objects_project_created_idx
  ON storage_objects(project_id, created_at DESC);

INSERT INTO logabase_schema_migrations(version)
VALUES ('0003_storage')
ON CONFLICT (version) DO NOTHING;
