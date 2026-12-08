-- PRO público solo con entitlement vigente (quita el OR sticky de perfiles.es_pro)

CREATE OR REPLACE VIEW public.perfiles_pro_publicos AS
SELECT
  p.id,
  p.nombre,
  p.descripcion_profesion,
  p.estado,
  p.verificado,
  p.avatar_url,
  true AS es_pro
FROM public.perfiles p
WHERE EXISTS (
  SELECT 1
  FROM public.ecosistema_entitlements e
  WHERE e.user_id = p.id
    AND e.producto IN ('contacneed_pro', 'cms_plus')
    AND e.status = 'active'
    AND (e.expires_at IS NULL OR e.expires_at > now())
);

GRANT SELECT ON public.perfiles_pro_publicos TO anon, authenticated;

-- Limpia flags sticky de perfiles cuyo entitlement ya no está vigente
UPDATE public.perfiles p
SET es_pro = false,
    pro_plan_type = NULL
WHERE p.es_pro = true
  AND NOT EXISTS (
    SELECT 1
    FROM public.ecosistema_entitlements e
    WHERE e.user_id = p.id
      AND e.producto IN ('contacneed_pro', 'cms_plus')
      AND e.status = 'active'
      AND (e.expires_at IS NULL OR e.expires_at > now())
  )
  AND COALESCE(p.is_admin, false) = false
  AND COALESCE(p.es_fundador, false) = false;
