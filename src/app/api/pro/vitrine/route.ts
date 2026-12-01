import { NextResponse } from 'next/server';
import { proDeLaRequête } from '@/lib/auth';
import { getSupabaseService } from '@/lib/supabase';
import { CATÉGORIES } from '@/lib/format';
import { sluguifier } from '@/lib/slug';

// ═══════════════════════════════════════════════════════════════════
// LA VITRINE DU PRESTATAIRE (01/12) — sa boutique à lui : enseigne,
// métiers, villes, présentation, téléphone, photos. LE GESTE DE
// PUBLICATION est le sien (règle n°1 : rien ne vit sans lui) — la
// vitrine posée, l'annuaire la porte au monde et les conciergeries
// la trouvent. La dépublication retire l'annuaire, jamais la vitrine.
// ═══════════════════════════════════════════════════════════════════

const COLONNES = 'nom, email, enseigne, metiers, villes, presentation, telephone, slug, vitrine_photos, vitrine_publique, vitrine_le';
const clésValides = CATÉGORIES.map((c) => c.cle as string);

export async function GET(req: Request) {
  const pro = await proDeLaRequête(req);
  if (!pro) return NextResponse.json({ erreur: 'session' }, { status: 401 });
  const { data } = await getSupabaseService()
    .from('pros').select(COLONNES).eq('id', pro.id).maybeSingle();
  return NextResponse.json({ vitrine: data ?? null });
}

export async function POST(req: Request) {
  const pro = await proDeLaRequête(req);
  if (!pro) return NextResponse.json({ erreur: 'session' }, { status: 401 });
  if (pro.famille !== 'prestataire') {
    return NextResponse.json({ erreur: 'La vitrine vit chez les prestataires — votre compte est conciergerie.' }, { status: 403 });
  }

  const corps = await req.json().catch(() => ({}));
  const sb = getSupabaseService();

  if (corps.action === 'enregistrer') {
    const metiers = Array.isArray(corps.metiers)
      ? corps.metiers.filter((m: unknown) => typeof m === 'string' && clésValides.includes(m as string)).slice(0, 8)
      : pro.metiers;
    const villes = Array.isArray(corps.villes)
      ? corps.villes.map((v: unknown) => String(v).trim()).filter(Boolean).slice(0, 12)
      : [];
    const enseigne = typeof corps.enseigne === 'string' ? corps.enseigne.trim().slice(0, 120) : '';
    const presentation = typeof corps.presentation === 'string' ? corps.presentation.trim().slice(0, 2000) : '';
    const telephone = typeof corps.telephone === 'string' ? corps.telephone.trim().slice(0, 40) : '';
    if (!enseigne && !pro.nom) return NextResponse.json({ erreur: 'le nom est requis' }, { status: 400 });

    const { error } = await sb.from('pros').update({
      ...(enseigne ? { nom: enseigne, enseigne } : {}),
      metiers, villes,
      presentation: presentation || null,
      telephone: telephone || null,
    }).eq('id', pro.id);
    if (error) return NextResponse.json({ erreur: 'base' }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // LE GESTE DE PUBLICATION — le slug naît de l'enseigne (ou du nom),
  // se pare d'un suffixe court si un cousin l'a déjà pris.
  if (corps.action === 'publier') {
    const base = sluguifier(pro.enseigne || pro.nom || 'prestataire') || 'prestataire';
    let slug = base;
    for (let i = 0; i < 5; i++) {
      const { data: pris } = await sb.from('pros').select('id').eq('slug', slug).maybeSingle();
      if (!pris || pris.id === pro.id) break;
      slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    }
    const { data: moi } = await sb.from('pros').select('villes, metiers').eq('id', pro.id).maybeSingle();
    const villes = (moi?.villes as string[] | null) ?? [];
    const metiers = (moi?.metiers as string[] | null) ?? [];
    if (!villes.length) return NextResponse.json({ erreur: 'Posez au moins une ville avant de publier — c\'est elle qui fabrique votre page.' }, { status: 400 });
    if (!metiers.length) return NextResponse.json({ erreur: 'Posez au moins un métier avant de publier.' }, { status: 400 });
    const { error } = await sb.from('pros')
      .update({ vitrine_publique: true, vitrine_le: new Date().toISOString(), slug })
      .eq('id', pro.id);
    if (error) return NextResponse.json({ erreur: 'base' }, { status: 500 });
    return NextResponse.json({ ok: true, slug });
  }

  if (corps.action === 'depublier') {
    const { error } = await sb.from('pros')
      .update({ vitrine_publique: false }).eq('id', pro.id);
    if (error) return NextResponse.json({ erreur: 'base' }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ erreur: 'action inconnue' }, { status: 400 });
}
