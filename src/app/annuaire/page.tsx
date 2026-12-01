import type { Metadata } from 'next';
import Link from 'next/link';
import { getSupabaseService } from '@/lib/supabase';
import { labelCatégorie } from '@/lib/format';

// ═══════════════════════════════════════════════════════════════════
// L'ANNUAIRE (01/12) — les vitrines publiques des prestataires, par
// VILLE et par MÉTIER. C'est l'aimant (la page se partage, se
// référence, se montre en démarchage : « X prestataires attendent
// déjà dans votre zone ») et la porte du chemin inversé JOBZON —
// la terre chaude était côté offre, l'annuaire la montre.
// ═══════════════════════════════════════════════════════════════════

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'L\'annuaire des prestataires',
  description: 'Ménage, jardin, piscine, petits travaux — les prestataires de confiance près de chez vous, vus par leurs vitrines. Gratuit, direct, sans intermédiaire.',
};

type Ligne = {
  slug: string; nom: string; enseigne: string | null;
  metiers: string[]; villes: string[]; presentation: string | null;
  vitrine_photos: string[]; vitrine_le: string | null;
};

export default async function PageAnnuaire({
  searchParams,
}: { searchParams?: { ville?: string; metier?: string } }) {
  const { ville, metier } = (await searchParams) ?? {};

  const sb = getSupabaseService();
  let requête = sb.from('pros')
    .select('slug, nom, enseigne, metiers, villes, presentation, vitrine_photos, vitrine_le')
    .eq('famille', 'prestataire')
    .eq('vitrine_publique', true)
    .order('vitrine_le', { ascending: false })
    .limit(200);
  // Le filtre par VILLE : la liste PostgreSQL contient la ville.
  if (ville) requête = requête.contains('villes', [ville]);
  if (metier) requête = requête.contains('metiers', [metier]);
  const { data } = await requête;
  const lignes = (data as Ligne[] | null) ?? [];

  // Les facettes présentes — les pastilles ne proposent que du vrai.
  const villes = Array.from(new Set(lignes.flatMap((l) => l.villes ?? []))).sort();
  const metiers = Array.from(new Set(lignes.flatMap((l) => l.metiers ?? []))).sort();

  const URL_PHOTOS = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '') + '/storage/v1/object/public/preuves/';
  const lien = (over: { ville?: string; metier?: string }) => {
    const p = new URLSearchParams();
    const v = over.ville !== undefined ? over.ville : ville;
    const m = over.metier !== undefined ? over.metier : metier;
    if (v) p.set('ville', v);
    if (m) p.set('metier', m);
    const q = p.toString();
    return q ? `/annuaire?${q}` : '/annuaire';
  };

  return (
    <main className="min-h-screen bg-pierre">
      <header className="bg-vert-nuit px-5 py-8 text-center">
        <Link href="/" className="inline-flex items-center justify-center gap-3">
          <img src="/logo-job.png" alt="JOBLIVE" className="h-10 w-auto" />
          <span className="font-titre text-xl font-bold tracking-[0.14em] text-white">JOBLIVE</span>
        </Link>
        <h1 className="mt-4 font-titre text-2xl font-bold text-white">L&apos;annuaire des prestataires</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-pierre">
          Ménage, jardin, piscine, petits travaux — les prestataires de confiance près de chez
          vous, avec leur travail en vitrine. <strong className="text-white">Direct, sans intermédiaire.</strong>
        </p>
      </header>

      <section className="mx-auto max-w-2xl px-5 py-6">
        {/* LES PASTILLES DE FILTRE — que du présent, jamais du vide */}
        {(villes.length > 0 || metiers.length > 0) && (
          <div className="carte-preuve mb-5 p-4">
            {villes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-graphite">Villes :</span>
                {ville && <Link href={lien({ ville: '' })} className="rounded-full bg-vermillon px-3 py-1 text-xs font-bold text-white">{ville} ✕</Link>}
                {!ville && villes.map((v) => (
                  <Link key={v} href={lien({ ville: v })} className="rounded-full border-[1.5px] border-vert/25 bg-white px-3 py-1 text-xs font-semibold text-vert transition hover:border-vert">{v}</Link>
                ))}
              </div>
            )}
            {metiers.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-graphite">Métiers :</span>
                {metier && <Link href={lien({ metier: '' })} className="rounded-full bg-vermillon px-3 py-1 text-xs font-bold text-white">{labelCatégorie(metier)} ✕</Link>}
                {!metier && metiers.map((m) => (
                  <Link key={m} href={lien({ metier: m })} className="rounded-full border-[1.5px] border-vert/25 bg-white px-3 py-1 text-xs font-semibold text-vert transition hover:border-vert">{labelCatégorie(m)}</Link>
                ))}
              </div>
            )}
          </div>
        )}

        {lignes.length === 0 ? (
          <div className="carte-preuve p-8 text-center">
            <p className="font-titre text-lg font-bold text-vert">L&apos;annuaire sème</p>
            <p className="mt-2 text-sm leading-relaxed text-graphite">
              Les premières vitrines arrivent — vous êtes ménage, jardin, piscine, petits travaux ?{' '}
              <Link href="/inscription" className="font-semibold text-vert underline underline-offset-2">Posez la vôtre, gratuite</Link>.
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            {lignes.map((l) => (
              <Link key={l.slug} href={`/prestataire/${l.slug}`} className="carte-preuve block p-5 transition hover:shadow-haute">
                <div className="flex items-start gap-4">
                  {l.vitrine_photos?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={URL_PHOTOS + l.vitrine_photos[0]} alt=""
                      className="h-16 w-16 shrink-0 rounded-conteneur object-cover" />
                  ) : (
                    <span className="monogramme flex h-16 w-16 shrink-0 items-center justify-center rounded-conteneur bg-vert text-lg font-bold text-white">
                      {(l.enseigne ?? l.nom ?? '?').slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <b className="font-titre text-base text-vert">{l.enseigne ?? l.nom}</b>
                      <span className="text-xs text-graphite">📍 {(l.villes ?? []).slice(0, 3).join(', ')}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {(l.metiers ?? []).map((m) => (
                        <span key={m} className="rounded-full bg-vert/10 px-2.5 py-0.5 text-[11px] font-semibold text-vert">{labelCatégorie(m)}</span>
                      ))}
                    </div>
                    {l.presentation && (
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-graphite">{l.presentation}</p>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        <p className="mt-8 border-t border-pierre-sombre pt-4 text-center text-xs leading-relaxed text-graphite">
          Vous êtes prestataire ?{' '}
          <Link href="/inscription" className="font-semibold text-vert underline underline-offset-2">Votre vitrine, gratuite</Link>
          {' '}· Vous êtes conciergerie ?{' '}
          <Link href="/conciergerie" className="font-semibold text-vert underline underline-offset-2">La maison vous attend</Link>
        </p>
      </section>
    </main>
  );
}
