-- ═══════════════════════════════════════════════════════════════════
-- 016 — LE LIVRET D'ACCUEIL BIENDISPO (08/12) : liaison mandat ↔ bien
-- Biendispo + dose paramétrable par cible et par rubrique.
-- Miroir exact de 009_pont_resacap.sql (unit_resacap / saison_visible) :
--   • pros.email_biendispo : email du compte Biendispo (facultatif —
--     repli automatique sur pros.email, déjà pairé par le pont compte).
--   • mandats.bien_biendispo : snapshot { id, titre, ville } du bien lié.
--   • mandats.livret_proprietaire_visible + _rubriques : dose /j/[code].
--   • mandats.livret_intervenant_visible  + _rubriques : dose /m/[jeton]
--     (uniquement après acceptation de l'ordre de mission, garde serveur).
-- RLS déjà active (zéro policy) sur pros et mandats.
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE pros
  ADD COLUMN IF NOT EXISTS email_biendispo TEXT;

ALTER TABLE mandats
  ADD COLUMN IF NOT EXISTS bien_biendispo JSONB,
  ADD COLUMN IF NOT EXISTS livret_proprietaire_visible BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS livret_proprietaire_rubriques TEXT[],
  ADD COLUMN IF NOT EXISTS livret_intervenant_visible BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS livret_intervenant_rubriques TEXT[];

NOTIFY pgrst, 'reload schema';
