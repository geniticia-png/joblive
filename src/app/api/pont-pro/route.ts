import { NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { getSupabaseService } from '@/lib/supabase';

// ═══════════════════════════════════════════════════════════════════
// /api/pont-pro (04/12) — LA FACE PRO DU PONT VERS BIENDISPO.
// -------------------------------------------------------------------
// La sœur Biendispo invite Joblive dans le dossier atelier (l'onglet
// PROPRIÉTAIRE) : pour y dire l'état du journal — pro connu ou porte
// à ouvrir — elle demande « connais-tu cet email ? ». Même doctrine
// que le pont compte dans l'autre sens : demande SCELLÉE (HMAC
// SECRET_PARTENAIRES sur pont-pro:connaitre:{email}), réponse SOBRE
// (pro, famille, nb_mandats — ni nom d'enseigne, ni téléphone).
// Ne s'utilise QUE côté serveur de la sœur (jamais un navigateur).
// ═══════════════════════════════════════════════════════════════════

export const runtime = 'nodejs';

function sceauValide(action: string, email: string, sceau: string): boolean {
  if (!process.env.SECRET_PARTENAIRES || !sceau) return false;
  const attendu = createHmac('sha256', process.env.SECRET_PARTENAIRES)
    .update(`pont-pro:${action}:${email}`)
    .digest('base64url');
  const a = Buffer.from(attendu);
  const b = Buffer.from(sceau);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  try {
    const c = await req.json() as { action?: string; email?: string; sceau?: string };
    const action = c.action === 'connaitre' ? c.action : '';
    const email = (c.email ?? '').trim().toLowerCase();
    if (!action || !email || !email.includes('@') || !sceauValide(action, email, c.sceau ?? '')) {
      return NextResponse.json({ ok: false, raison: 'sceau invalide' }, { status: 400 });
    }

    const sb = getSupabaseService();
    const { data: pros } = await sb.from('pros')
      .select('id, email, famille').ilike('email', email).limit(2);
    const pro = (pros ?? []).find((p: { email?: string | null }) => (p.email ?? '').toLowerCase() === email);
    if (!pro) {
      // Pas de compte : ce n'est pas une erreur, c'est l'état « porte à
      // ouvrir » — la sœur invitera le lien magique (la garde ③ laisse
      // passer les hébergeurs Biendispo).
      return NextResponse.json({ ok: true, pro: false, nb_mandats: 0 });
    }

    const { count } = await sb.from('mandats')
      .select('id', { count: 'exact', head: true }).eq('pro_id', pro.id);
    return NextResponse.json({
      ok: true,
      pro: true,
      famille: pro.famille ?? null,
      nb_mandats: count ?? 0,
    });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
