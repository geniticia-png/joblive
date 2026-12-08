import { NextResponse } from 'next/server';
import { proDeLaRequête } from '@/lib/auth';
import { getSupabaseService } from '@/lib/supabase';
import { biensBiendispo } from '@/lib/pont-biendispo';
import { nettoyerRubriques } from '@/lib/livret-biendispo';

// ═══════════════════════════════════════════════════════════════════
// LE LIEN BIENDISPO — LIVRET D'ACCUEIL (08/12) : miroir de
// /api/pro/resacap. La conciergerie relie son mandat au bien qui vit
// chez Biendispo et règle finement la dose :
//   • Journal propriétaire (/j/[code]) : visible + rubriques
//   • Intervenants (/m/[jeton], après acceptation) : visible + rubriques
// ═══════════════════════════════════════════════════════════════════

export async function GET(req: Request) {
  const pro = await proDeLaRequête(req);
  if (!pro) return NextResponse.json({ erreur: 'session' }, { status: 401 });
  const { data } = await getSupabaseService()
    .from('pros')
    .select('email, email_biendispo')
    .eq('id', pro.id)
    .maybeSingle();
  return NextResponse.json({
    email_biendispo: data?.email_biendispo || data?.email || null,
    email_surcharge: data?.email_biendispo ?? null,
  });
}

export async function POST(req: Request) {
  const pro = await proDeLaRequête(req);
  if (!pro) return NextResponse.json({ erreur: 'session' }, { status: 401 });
  const sb = getSupabaseService();
  const corps = await req.json().catch(() => ({}));
  const action: string = corps.action ?? '';

  switch (action) {
    case 'email': {
      const email = typeof corps.email === 'string' ? corps.email.trim().slice(0, 160) : '';
      await sb.from('pros').update({ email_biendispo: email || null }).eq('id', pro.id);
      return NextResponse.json({ ok: true });
    }

    case 'biens': {
      const { data } = await sb
        .from('pros')
        .select('email, email_biendispo')
        .eq('id', pro.id)
        .maybeSingle();
      const email = (data?.email_biendispo || data?.email || '').trim();
      if (!email) {
        return NextResponse.json({ erreur: 'posez d’abord votre email Biendispo' }, { status: 400 });
      }
      try {
        const r = await biensBiendispo(email);
        return NextResponse.json({ biens: r.biens ?? [], email });
      } catch (e) {
        const detail = e instanceof Error ? ` (${e.message})` : '';
        return NextResponse.json(
          { erreur: `Biendispo ne répond pas — vérifiez l’email du compte${detail}` },
          { status: 502 }
        );
      }
    }

    case 'lier': {
      if (!corps.mandat_id) return NextResponse.json({ erreur: 'mandat requis' }, { status: 400 });
      const { data: mandat } = await sb
        .from('mandats')
        .select('id')
        .eq('id', corps.mandat_id)
        .eq('pro_id', pro.id)
        .maybeSingle();
      if (!mandat) return NextResponse.json({ erreur: 'inconnu' }, { status: 404 });

      const bien =
        corps.bien && typeof corps.bien.id === 'string' && typeof corps.bien.titre === 'string'
          ? {
              id: corps.bien.id,
              titre: String(corps.bien.titre).slice(0, 140),
              ville: typeof corps.bien.ville === 'string' ? corps.bien.ville.slice(0, 80) : null,
            }
          : null;

      await sb
        .from('mandats')
        .update({
          bien_biendispo: bien,
          ...(bien
            ? {}
            : {
                livret_proprietaire_visible: false,
                livret_intervenant_visible: false,
              }),
        })
        .eq('id', corps.mandat_id)
        .eq('pro_id', pro.id);

      return NextResponse.json({ ok: true });
    }

    case 'regler-livret': {
      if (!corps.mandat_id) return NextResponse.json({ erreur: 'mandat requis' }, { status: 400 });
      const { data: mandat } = await sb
        .from('mandats')
        .select('id, bien_biendispo')
        .eq('id', corps.mandat_id)
        .eq('pro_id', pro.id)
        .maybeSingle();
      if (!mandat) return NextResponse.json({ erreur: 'inconnu' }, { status: 404 });

      const veutProprio =
        corps.livret_proprietaire_visible !== undefined
          ? Boolean(corps.livret_proprietaire_visible)
          : undefined;
      const veutIntervenant =
        corps.livret_intervenant_visible !== undefined
          ? Boolean(corps.livret_intervenant_visible)
          : undefined;

      if ((veutProprio || veutIntervenant) && !mandat.bien_biendispo) {
        return NextResponse.json({ erreur: 'liez d’abord un bien Biendispo' }, { status: 400 });
      }

      const maj: Record<string, unknown> = {};
      if (veutProprio !== undefined) maj.livret_proprietaire_visible = veutProprio;
      if (corps.livret_proprietaire_rubriques !== undefined) {
        maj.livret_proprietaire_rubriques = nettoyerRubriques(corps.livret_proprietaire_rubriques);
      }
      if (veutIntervenant !== undefined) maj.livret_intervenant_visible = veutIntervenant;
      if (corps.livret_intervenant_rubriques !== undefined) {
        maj.livret_intervenant_rubriques = nettoyerRubriques(corps.livret_intervenant_rubriques);
      }

      const { error } = await sb
        .from('mandats')
        .update(maj)
        .eq('id', corps.mandat_id)
        .eq('pro_id', pro.id);
      if (error) return NextResponse.json({ erreur: 'base' }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ erreur: 'action inconnue' }, { status: 400 });
  }
}
