-- ═══════════════════════════════════════════════════════════════════
-- (01/12) LES PRESTATAIRES ENTRANTE DANS LA MAISON — le chemin inversé
-- de la vision JOBZON (voir Resacap/06-business/jobzon-la-vision.md) :
-- la terre chaude est côté offre, on ouvre l'inscription aux
-- prestataires AVANT que les conciergeries configurent leurs
-- intervenants. La porte conciergerie (/connexion + /api/acces, le
-- pont RésaCap) reste VERROUILLÉE — l'ouverture vit par la porte
-- neuve /inscription, sans garde.
--
-- LE MODÈLE : pros gagne une FAMILLE ('conciergerie' par défaut —
-- tous les comptes vivants restent ce qu'ils sont — | 'prestataire')
-- et les colonnes de la VITRINE : LA VILLE plutôt que le rayon km
-- (gravé : saisie 30 secondes, pages publiques toutes seules),
-- présentation, téléphone, photos, slug unique, le drapeau de
-- publication (règle n°1 : rien ne vit sans le geste du prestataire).
--
-- Photos vitrine : bucket preuves sous vitrine/<pro_id>/<uuid>.<ext>
-- — public par design, une vitrine se voit.
-- ═══════════════════════════════════════════════════════════════════

alter table pros
  add column if not exists famille text not null default 'conciergerie'
    check (famille in ('conciergerie', 'prestataire')),
  -- (01/12) LA VILLE plutôt que le rayon : la liste des villes où le
  -- prestataire travaille (« Les Trois-Îlets, Le Diamant… »).
  add column if not exists villes text[] not null default '{}',
  add column if not exists presentation text,
  add column if not exists telephone text,
  add column if not exists slug text unique,
  add column if not exists vitrine_photos text[] not null default '{}',
  -- Règle n°1 : la vitrine ne vit pas sans le geste du prestataire.
  add column if not exists vitrine_publique boolean not null default false,
  add column if not exists vitrine_le timestamptz;

-- L'annuaire interroge par famille + publication : l'index partiel
-- porte les lectures publiques.
create index if not exists idx_pros_annuaire
  on pros (famille, vitrine_le desc) where vitrine_publique;

-- La doctrine, vérifiée au ALTER (leçon RésaCap 18/11 : elle ne se
-- présume pas) — pros l'a depuis 001, on la re-crie pour le journal.
alter table pros enable row level security;
