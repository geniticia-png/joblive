import { livretBiendispo } from './pont-biendispo';
import {
  RUBRIQUES_DEFAUT_INTERVENANT,
  filtrerLivretParRubriques,
  livretContientDonnees,
  type BienBiendispoSnap,
  type LivretBiendispo,
  type RubriqueLivret,
} from './livret-biendispo';

// ═══════════════════════════════════════════════════════════════════
// GARDE SERVEUR UNIQUE DU LIVRET POUR UN INTERVENANT (/m/[jeton]).
// Partagée entre SSR (m/[jeton]/page.tsx) et API (api/mission-jeton) :
//   1. JAMAIS appelé ni renvoyé tant que mission.accepte_le est null.
//   2. JAMAIS renvoyé si livret_intervenant_visible est false.
//   3. Re-filtré côté serveur par livret_intervenant_rubriques (défaut
//      terrain : acces, wifi, appareils, regles_depart, contacts)
//      intersecté avec ce que Biendispo autorise.
//   4. Muet par conception : une sœur silencieuse ne casse jamais /m.
// ═══════════════════════════════════════════════════════════════════

export type MandatPourLivretIntervenant = {
  bien_biendispo?: BienBiendispoSnap | null;
  livret_intervenant_visible?: boolean | null;
  livret_intervenant_rubriques?: RubriqueLivret[] | null;
  pros?:
    | { email?: string | null; email_biendispo?: string | null }
    | Array<{ email?: string | null; email_biendispo?: string | null }>
    | null;
};

export type LivretIntervenantPayload = {
  bien: BienBiendispoSnap;
  livret: LivretBiendispo;
};

export async function chargerLivretIntervenant(
  accepteLe: string | null | undefined,
  mandat: MandatPourLivretIntervenant | null | undefined
): Promise<LivretIntervenantPayload | null> {
  // PORTE SERVEUR STRICTE : rien ne sort avant la signature de la mission.
  if (!accepteLe) return null;
  if (!mandat?.bien_biendispo?.id || !mandat.livret_intervenant_visible) return null;

  const pro = Array.isArray(mandat.pros) ? mandat.pros[0] : mandat.pros;
  const email = (pro?.email_biendispo || pro?.email || '').trim();
  if (!email) return null;

  const rubriquesCible =
    mandat.livret_intervenant_rubriques !== null &&
    mandat.livret_intervenant_rubriques !== undefined
      ? mandat.livret_intervenant_rubriques
      : RUBRIQUES_DEFAUT_INTERVENANT;

  if (rubriquesCible.length === 0) return null;

  try {
    const r = await livretBiendispo(email, mandat.bien_biendispo.id);
    if (!r?.ok || !r.partage_actif || !r.livret) return null;
    const autorisees = new Set<RubriqueLivret>(r.rubriques_autorisees ?? []);
    const effectives = rubriquesCible.filter((k) => autorisees.has(k));
    if (effectives.length === 0) return null;
    const filtre = filtrerLivretParRubriques(r.livret, effectives, false);
    if (r.livret.arrivee_heure) filtre.arrivee_heure = r.livret.arrivee_heure;
    if (r.livret.depart_heure) filtre.depart_heure = r.livret.depart_heure;
    if (!livretContientDonnees(filtre)) return null;
    return {
      bien: r.bien ?? mandat.bien_biendispo,
      livret: filtre,
    };
  } catch {
    return null;
  }
}
