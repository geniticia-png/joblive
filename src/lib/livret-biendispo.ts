// ═══════════════════════════════════════════════════════════════════
// LIVRET BIENDISPO — types et filtrage par rubriques (client-safe).
// Miroir strict du contrat Biendispo (src/lib/livret/types.ts).
// ═══════════════════════════════════════════════════════════════════

export const RUBRIQUES_LIVRET = [
  { cle: 'acces', label: 'Accès & clés', detail: 'Digicode, boîte à clés, parking' },
  { cle: 'wifi', label: 'Wi-Fi', detail: 'Réseau, mot de passe, notes' },
  { cle: 'appareils', label: 'Appareils', detail: 'Modes d’emploi du logement' },
  { cle: 'regles_depart', label: 'Règles & départ', detail: 'Règles maison et consignes départ' },
  { cle: 'quartier', label: 'Autour du logement', detail: 'Bonnes adresses locales' },
  { cle: 'contacts', label: 'Contacts utiles', detail: 'Conciergerie, gardien, urgences' },
] as const;

export type RubriqueLivret = (typeof RUBRIQUES_LIVRET)[number]['cle'];

export const TOUTES_RUBRIQUES_LIVRET: RubriqueLivret[] = RUBRIQUES_LIVRET.map((r) => r.cle);

export const RUBRIQUES_DEFAUT_INTERVENANT: RubriqueLivret[] = [
  'acces',
  'wifi',
  'appareils',
  'regles_depart',
  'contacts',
];

export type BienBiendispoSnap = {
  id: string;
  titre: string;
  ville: string | null;
};

export type BienBiendispoAnnuaire = BienBiendispoSnap & {
  livret_rempli: boolean;
  partage_actif: boolean;
  rubriques_autorisees: RubriqueLivret[];
};

export type LivretBiendispo = {
  accueil?: string;
  arrivee_heure?: string;
  depart_heure?: string;
  acces?: string;
  wifi?: { reseau?: string; mdp?: string; notes?: string };
  appareils?: { nom: string; note: string }[];
  regles?: string[];
  depart?: string[];
  quartier?: { nom: string; note: string }[];
  contacts?: { nom: string; tel: string; note: string }[];
};

const SET_RUBRIQUES = new Set<string>(TOUTES_RUBRIQUES_LIVRET);

export function nettoyerRubriques(brut: unknown): RubriqueLivret[] | null {
  if (brut === null || brut === undefined) return null;
  if (!Array.isArray(brut)) return null;
  const vu = new Set<RubriqueLivret>();
  for (const x of brut) {
    if (typeof x === 'string' && SET_RUBRIQUES.has(x)) vu.add(x as RubriqueLivret);
  }
  return TOUTES_RUBRIQUES_LIVRET.filter((r) => vu.has(r));
}

export function filtrerLivretParRubriques(
  l: LivretBiendispo,
  rubriques: readonly RubriqueLivret[],
  inclureAccueil = true
): LivretBiendispo {
  const autorisees = new Set<RubriqueLivret>(rubriques);
  const out: LivretBiendispo = {};

  if (inclureAccueil) {
    if (l.accueil) out.accueil = l.accueil;
    if (l.arrivee_heure) out.arrivee_heure = l.arrivee_heure;
    if (l.depart_heure) out.depart_heure = l.depart_heure;
  }

  if (autorisees.has('acces') && l.acces) out.acces = l.acces;
  if (autorisees.has('wifi') && l.wifi) out.wifi = { ...l.wifi };
  if (autorisees.has('appareils') && l.appareils?.length) out.appareils = [...l.appareils];
  if (autorisees.has('regles_depart')) {
    if (l.regles?.length) out.regles = [...l.regles];
    if (l.depart?.length) out.depart = [...l.depart];
  }
  if (autorisees.has('quartier') && l.quartier?.length) out.quartier = [...l.quartier];
  if (autorisees.has('contacts') && l.contacts?.length) out.contacts = [...l.contacts];

  return out;
}

export function livretContientDonnees(l: LivretBiendispo | null | undefined): boolean {
  if (!l) return false;
  return Boolean(
    l.accueil ||
      l.arrivee_heure ||
      l.depart_heure ||
      l.acces ||
      l.wifi?.reseau ||
      l.wifi?.mdp ||
      l.wifi?.notes ||
      (l.appareils && l.appareils.length > 0) ||
      (l.regles && l.regles.length > 0) ||
      (l.depart && l.depart.length > 0) ||
      (l.quartier && l.quartier.length > 0) ||
      (l.contacts && l.contacts.length > 0)
  );
}
