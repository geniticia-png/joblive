import { NextResponse } from 'next/server';
import { getSupabase, getSupabaseService } from '@/lib/supabase';
import { CATÉGORIES } from '@/lib/format';

// ═══════════════════════════════════════════════════════════════════
// LA NAISSANCE DU PRESTATAIRE (01/12) — appelée par /inscription au
// retour du lien magique, AVANT tout autre geste : le compte pros
// naît donc PRESTATAIRE (le repli générique de proDeLaRequête
// n'aura jamais le temps de le faire naître conciergerie).
//
// JAMAIS DE RÉTROGRADATION : un compte conciergerie VIVANT (des
// mandats) refuse ; un compte conciergerie VIDE (né d'un geste
// parasite entre les deux) se revendique — c'est la même personne
// qui vient de s'inscrire.
// ═══════════════════════════════════════════════════════════════════

const clésValides = CATÉGORIES.map((c) => c.cle as string);

export async function POST(req: Request) {
  const auth = req.headers.get('authorization') ?? '';
  const jeton = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!jeton) return NextResponse.json({ erreur: 'session' }, { status: 401 });

  const { data: userData, error } = await getSupabase().auth.getUser(jeton);
  if (error || !userData?.user) return NextResponse.json({ erreur: 'session' }, { status: 401 });
  const id = userData.user.id;
  const email = userData.user.email ?? '';

  const corps = await req.json().catch(() => ({}));
  const enseigne = typeof corps.enseigne === 'string' ? corps.enseigne.trim().slice(0, 120) : '';
  const metiers = Array.isArray(corps.metiers)
    ? corps.metiers.filter((m: unknown) => typeof m === 'string' && clésValides.includes(m as string)).slice(0, 8)
    : [];
  const villes = Array.isArray(corps.villes)
    ? corps.villes.map((v: unknown) => String(v).trim()).filter(Boolean).slice(0, 12)
    : [];

  const sb = getSupabaseService();
  const { data: existant } = await sb.from('pros').select('id, famille, enseigne').eq('id', id).maybeSingle();

  if (existant && existant.famille === 'conciergerie') {
    // Un compte conciergerie ne devient pas prestataire — sauf s'il
    // est VIDE (né du repli générique à l'instant, aucune donnée).
    const { count } = await sb.from('mandats').select('id', { count: 'exact', head: true }).eq('pro_id', id);
    if ((count ?? 0) > 0) {
      return NextResponse.json({ erreur: 'Ce compte vit déjà comme conciergerie — passez par la connexion habituelle.' }, { status: 409 });
    }
  }

  const nom = enseigne || email.split('@')[0];
  if (!existant) {
    const { error: errInsert } = await sb.from('pros')
      .insert({ id, email, nom, famille: 'prestataire', ...(enseigne ? { enseigne } : {}), metiers, villes });
    if (errInsert) return NextResponse.json({ erreur: 'base' }, { status: 500 });
    return NextResponse.json({ ok: true, né: true });
  }

  // Déjà prestataire (ou conciergerie vide à revendiquer) : les
  // métiers et villes de l'inscription se posent, la famille suit.
  const { error: errUpdate } = await sb.from('pros')
    .update({ famille: 'prestataire', metiers, villes, ...(enseigne ? { nom, enseigne } : {}) })
    .eq('id', id);
  if (errUpdate) return NextResponse.json({ erreur: 'base' }, { status: 500 });
  return NextResponse.json({ ok: true, né: false });
}
