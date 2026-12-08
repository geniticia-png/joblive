import { getSupabaseService } from '@/lib/supabase';
import { chargerLivretIntervenant } from '@/lib/livret-intervenant';
import { MissionDuTier, MissionMorte } from './vue';

// ═══════════════════════════════════════════════════════════════════
// L'ÉCRAN DU TIER (étape ③-bis) — Marie ouvre le lien que la
// conciergerie lui a envoyé : SA mission, sans compte, les mains
// libres. Le jeton est le droit d'agir ; la mission close le ferme.
// ═══════════════════════════════════════════════════════════════════
export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { jeton: string } }) {
  const nu = params.jeton.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const sb = getSupabaseService();
  const { data: mission } = await sb.from('missions')
    .select('id, titre, statut, prevue_le, prix, conditions, accepte_le, tiers(nom), mandats(client_nom, lieu, bien_biendispo, livret_intervenant_visible, livret_intervenant_rubriques, pros(email, email_biendispo)), mission_elements(id, libelle, genre, fait, commentaire, ordre), mission_preuves(id, chemin, horodatage, element_id)')
    .eq('jeton', nu)
    .maybeSingle();

  if (!mission) return <MissionMorte raison="inconnu" />;
  const vivante = mission.statut === 'a_faire' || mission.statut === 'en_cours';
  if (!vivante) return <MissionMorte raison={mission.statut} />;

  const mandatBrut = Array.isArray(mission.mandats) ? mission.mandats[0] : mission.mandats;
  // GARDE SERVEUR STRICTE : null tant que accepte_le n'est pas posé.
  const livret = await chargerLivretIntervenant(mission.accepte_le, mandatBrut as any);

  const missionPropre = {
    ...mission,
    mandats: mandatBrut
      ? { client_nom: (mandatBrut as any).client_nom, lieu: (mandatBrut as any).lieu }
      : null,
    livret,
  };

  return <MissionDuTier jeton={nu} mission={missionPropre as unknown as import('./vue').MissionLégère} />;
}
