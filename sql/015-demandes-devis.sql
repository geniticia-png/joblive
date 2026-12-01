-- ═══════════════════════════════════════════════════════════════════
-- (01/12 soir) LES DEMANDES DE DEVIS — la conversation d'avant la
-- mission (étape ② du bassin, vision JOBZON).
--
-- LA BOUCLE : la conciergerie pose une DEMANDE (métier × ville) →
-- le BASSIN la montre aux prestataires publiés de la zone → ils
-- RÉPONDENT (message + montant + délai) → la conciergerie CHOISIT →
-- le TIERS NAÎT DE L'ANNUAIRE (lié au compte prestataire) et la
-- MISSION NAÎT PORTEUSE DU DEVIS (prix = montant, conditions =
-- message, jeton /m) → le pipeline existant fait le reste.
--
-- LE PAIEMENT RESTE ENTRE EUX : montant est un TEXTE LIBRE, comme
-- missions.prix — la maison ne chiffre pas, jamais de commission.
-- ═══════════════════════════════════════════════════════════════════

create table demandes (
  id uuid primary key default gen_random_uuid(),
  -- LA CONCIERGERIE qui demande (jamais un prestataire).
  pro_id uuid not null references pros(id) on delete cascade,
  -- Le bien concerné (optionnel : une demande peut être hors mandat).
  mandat_id uuid references mandats(id) on delete set null,
  -- Le métier cherché (clé CATÉGORIES : menage, jardin, piscine…).
  metier text not null,
  -- La ville du bassin (LA VILLE plutôt que le rayon, gravé).
  ville text not null,
  titre text not null,
  description text,
  prevue_le date,
  statut text not null default 'ouverte' check (statut in ('ouverte', 'choisie', 'annulee')),
  fermee_le timestamptz,
  -- Le regard de la conciergerie sur les réponses (patron codes.vu_le).
  vue_le timestamptz,
  cree_le timestamptz not null default now()
);

create table devis (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references demandes(id) on delete cascade,
  -- Le prestataire COMPTE qui répond.
  prestataire_id uuid not null references pros(id) on delete cascade,
  message text,
  -- TEXTE LIBRE, comme missions.prix (« 45 € », « 20 €/h ») — la
  -- maison ne chiffre pas.
  montant text,
  delai text,
  statut text not null default 'propose' check (statut in ('propose', 'accepte', 'ecarte')),
  choisi_le timestamptz,
  cree_le timestamptz not null default now(),
  -- Un devis par prestataire par demande — amendable, jamais doublé.
  unique (demande_id, prestataire_id)
);

create index if not exists idx_demandes_bassin
  on demandes (ville, metier) where statut = 'ouverte';
create index if not exists idx_devis_demande on devis (demande_id);

-- (01/12) LE LIEN « PIOCHÉ DANS L'ANNUAIRE » (gravé dans la vision) :
-- un tiers peut POINTER le compte prestataire d'où il vient — le
-- jour du devis choisi, le tiers naît déjà relié à sa vitrine.
alter table tiers
  add column if not exists compte_pro_id uuid references pros(id) on delete set null;

-- La doctrine, vérifiée au CREATE (jamais présupposée).
alter table demandes enable row level security;
alter table devis enable row level security;
