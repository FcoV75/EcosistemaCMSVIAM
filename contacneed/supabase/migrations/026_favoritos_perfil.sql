-- Favoritos de perfil: bookmark privado para no perder a profesionales útiles.
-- No notifica a la persona marcada. Distinto de amistad (contactos) y de estrellas (calificaciones).

CREATE TABLE IF NOT EXISTS public.favoritos_perfil (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
  favorito_id uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (usuario_id, favorito_id),
  CHECK (usuario_id <> favorito_id)
);

CREATE INDEX IF NOT EXISTS idx_favoritos_perfil_usuario
  ON public.favoritos_perfil (usuario_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_favoritos_perfil_favorito
  ON public.favoritos_perfil (favorito_id);

ALTER TABLE public.favoritos_perfil ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS favoritos_perfil_select_own ON public.favoritos_perfil;
CREATE POLICY favoritos_perfil_select_own
  ON public.favoritos_perfil
  FOR SELECT
  TO authenticated
  USING (auth.uid() = usuario_id);

DROP POLICY IF EXISTS favoritos_perfil_insert_own ON public.favoritos_perfil;
CREATE POLICY favoritos_perfil_insert_own
  ON public.favoritos_perfil
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = usuario_id AND usuario_id <> favorito_id);

DROP POLICY IF EXISTS favoritos_perfil_delete_own ON public.favoritos_perfil;
CREATE POLICY favoritos_perfil_delete_own
  ON public.favoritos_perfil
  FOR DELETE
  TO authenticated
  USING (auth.uid() = usuario_id);
