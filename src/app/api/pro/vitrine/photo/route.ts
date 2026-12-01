import { NextResponse } from 'next/server';
import { proDeLaRequête } from '@/lib/auth';
import { getSupabaseService } from '@/lib/supabase';

// LA PHOTO DE VITRINE — upload FormData au bucket preuves, sous
// vitrine/<pro_id>/<uuid>.<ext> (public par design : une vitrine se
// voit). Huit photos maximum — la boutique, pas l'album.
export async function POST(req: Request) {
  const pro = await proDeLaRequête(req);
  if (!pro) return NextResponse.json({ erreur: 'session' }, { status: 401 });
  if (pro.famille !== 'prestataire') {
    return NextResponse.json({ erreur: 'réservé aux prestataires' }, { status: 403 });
  }

  const sb = getSupabaseService();
  const { data: moi } = await sb.from('pros').select('vitrine_photos').eq('id', pro.id).maybeSingle();
  const photos = (moi?.vitrine_photos as string[] | null) ?? [];
  if (photos.length >= 8) {
    return NextResponse.json({ erreur: 'Huit photos suffisent — la boutique, pas l\'album.' }, { status: 400 });
  }

  const form = await req.formData();
  const fichier = form.get('fichier');
  if (!(fichier instanceof File)) return NextResponse.json({ erreur: 'corps' }, { status: 400 });

  const extension = (fichier.name.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const chemin = `vitrine/${pro.id}/${crypto.randomUUID()}.${extension}`;
  const bytes = new Uint8Array(await fichier.arrayBuffer());
  const { error: errUpload } = await sb.storage
    .from('preuves').upload(chemin, bytes, { contentType: fichier.type || 'image/jpeg', upsert: false });
  if (errUpload) return NextResponse.json({ erreur: 'stockage' }, { status: 500 });

  const { error } = await sb.from('pros')
    .update({ vitrine_photos: [...photos, chemin] }).eq('id', pro.id);
  if (error) return NextResponse.json({ erreur: 'base' }, { status: 500 });
  return NextResponse.json({ chemin });
}

// LE RETRAIT — la photo part du tableau (le fichier reste au coffre,
// inerte : les chemins sont UUID, personne ne le cherche).
export async function DELETE(req: Request) {
  const pro = await proDeLaRequête(req);
  if (!pro) return NextResponse.json({ erreur: 'session' }, { status: 401 });
  const corps = await req.json().catch(() => ({}));
  const chemin = typeof corps.chemin === 'string' ? corps.chemin : '';
  if (!chemin.startsWith(`vitrine/${pro.id}/`)) {
    return NextResponse.json({ erreur: 'Cette photo n\'est pas la vôtre.' }, { status: 403 });
  }
  const sb = getSupabaseService();
  const { data: moi } = await sb.from('pros').select('vitrine_photos').eq('id', pro.id).maybeSingle();
  const photos = (moi?.vitrine_photos as string[] | null) ?? [];
  const { error } = await sb.from('pros')
    .update({ vitrine_photos: photos.filter((p) => p !== chemin) }).eq('id', pro.id);
  if (error) return NextResponse.json({ erreur: 'base' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
