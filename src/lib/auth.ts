// ═══════════════════════════════════════════════════════════════════
// JOBLIVE — LA SESSION DU PRESTATAIRE : le magic link ouvre, le
// bearer token prouve. Les routes API vérifient toujours côté
// serveur (getUser) — le client ne s'auto-déclare jamais.
// ═══════════════════════════════════════════════════════════════════
import { getSupabase } from './supabase';

export interface Pro {
  id: string;
  nom: string;
  email: string;
  metiers: string[];
  enseigne: string | null;
  /** (01/12) conciergerie | prestataire — la porte d'entrée décide,
   *  jamais le compte lui-même : /inscription naît prestataire,
   *  /connexion (pont RésaCap) naît conciergerie. */
  famille: 'conciergerie' | 'prestataire';
}

/** Le pro authentifié d'une requête API (bearer → getUser → pros), ou null. */
export async function proDeLaRequête(req: Request): Promise<Pro | null> {
  const auth = req.headers.get('authorization') ?? '';
  const jeton = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!jeton) return null;
  try {
    const sb = getSupabase();
    const { data: userData, error } = await sb.auth.getUser(jeton);
    if (error || !userData?.user) return null;
    const service = await import('./supabase').then(m => m.getSupabaseService());
    const { data: pro } = await service
      .from('pros')
      .select('id, nom, email, metiers, enseigne, famille')
      .eq('id', userData.user.id)
      .maybeSingle();
    if (pro) return pro as Pro;
    // Première venue : le pro naît à sa première connexion validée —
    // en CONCIERGERIE par défaut (le compte générique de /connexion ;
    // la porte /inscription passe par /api/prestataire/naissance qui
    // pose la famille AVANT ce repli).
    const email = userData.user.email ?? '';
    const { data: né } = await service
      .from('pros')
      .insert({ id: userData.user.id, email, nom: email.split('@')[0] })
      .select('id, nom, email, metiers, enseigne, famille')
      .single();
    return (né as Pro) ?? null;
  } catch {
    return null;
  }
}

/** Le header bearer depuis la session navigateur (côté client). */
export async function entêteSession(): Promise<Record<string, string>> {
  const { data } = await getSupabase().auth.getSession();
  const jeton = data.session?.access_token;
  return jeton ? { authorization: `Bearer ${jeton}` } : {};
}
