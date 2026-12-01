import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSupabaseService } from '@/lib/supabase';
import { labelCatégorie } from '@/lib/format';
import { Icône, P_ANIMAUX, P_MENAGE, P_JARDIN, P_PISCINE, P_COURSES, P_ACCUEIL, P_LINGE, P_AUTRE } from '@/lib/icones';

// ═══════════════════════════════════════════════════════════════════
// LA VITRINE PUBLIQUE (01/12) — la boutique du prestataire, telle que
// les conciergeries et le monde la voient : le travail en photos, les
// métiers, les villes, le contact direct. Le pied relie la boucle :
// « vous êtes conciergerie ? » → /conciergerie.
// ═══════════════════════════════════════════════════════════════════

export const dynamic = 'force-dynamic';

const ICÔNES: Record<string, string> = {
  animaux: P_ANIMAUX, menage: P_MENAGE, jardin: P_JARDIN,
  piscine: P_PISCINE, courses: P_COURSES, accueil: P_ACCUEIL, linge: P_LINGE,
};

type Pro = {
  slug: string; nom: string; enseigne: string | null;
  metiers: string[]; villes: string[]; presentation: string | null;
  telephone: string | null; vitrine_photos: string[];
};

async function lire(slug: string): Promise<Pro | null> {
  const { data } = await getSupabaseService()
    .from('pros')
    .select('slug, nom, enseigne, metiers, villes, presentation, telephone, vitrine_photos')
    .eq('slug', slug)
    .eq('famille', 'prestataire')
    .eq('vitrine_publique', true)
    .maybeSingle();
  return (data as Pro | null) ?? null;
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const pro = await lire(params.slug).catch(() => null);
  if (!pro) return { title: 'Prestataire' };
  const nom = pro.enseigne ?? pro.nom;
  const métiers = (pro.metiers ?? []).map(labelCatégorie).join(', ');
  return {
    title: `${nom} — ${métiers || 'prestataire'}`,
    description: `${nom} : ${(pro.villes ?? []).join(', ')}. ${pro.presentation?.slice(0, 120) ?? 'Son travail en vitrine, contact direct.'}`,
  };
}

export default async function PageVitrine({ params }: { params: { slug: string } }) {
  const pro = await lire(params.slug);
  if (!pro) notFound();

  const URL_PHOTOS = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '') + '/storage/v1/object/public/preuves/';
  const nom = pro.enseigne ?? pro.nom;
  const photos = pro.vitrine_photos ?? [];

  return (
    <main className="min-h-screen bg-pierre">
      <header className="bg-vert-nuit px-5 py-8 text-center">
        <Link href="/annuaire" className="text-xs font-semibold text-pierre underline underline-offset-4">
          ← L&apos;annuaire
        </Link>
        <div className="mt-4 flex flex-col items-center">
          {photos[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={URL_PHOTOS + photos[0]} alt={nom}
              className="h-24 w-24 rounded-conteneur object-cover shadow-haute ring-4 ring-white/10" />
          ) : (
            <span className="monogramme flex h-24 w-24 items-center justify-center rounded-conteneur bg-white text-2xl font-bold text-vert-nuit">
              {nom.slice(0, 2).toUpperCase()}
            </span>
          )}
          <h1 className="mt-3 font-titre text-2xl font-bold text-white">{nom}</h1>
          <p className="mt-1 text-sm text-pierre">📍 {(pro.villes ?? []).join(' · ')}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            {(pro.metiers ?? []).map((m) => (
              <span key={m} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                {ICÔNES[m] && <Icône d={ICÔNES[m]} taille={13} />}
                {labelCatégorie(m)}
              </span>
            ))}
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-2xl px-5 py-6">
        {pro.presentation && (
          <div className="carte-preuve p-5">
            <p className="horodatage text-xs font-semibold tracking-widest text-vermillon">QUI</p>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-graphite">{pro.presentation}</p>
          </div>
        )}

        {!!photos.length && (
          <div className="mt-4">
            <p className="horodatage px-1 text-xs font-semibold tracking-widest text-vermillon">LE TRAVAIL VU</p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {photos.map((p) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p} src={URL_PHOTOS + p} alt="Le travail vu"
                  className="h-40 w-full rounded-conteneur object-cover shadow-carte" />
              ))}
            </div>
          </div>
        )}

        {pro.telephone && (
          <div className="carte-preuve mt-4 p-5 text-center">
            <p className="horodatage text-xs font-semibold tracking-widest text-vermillon">CONTACT DIRECT</p>
            <a href={`tel:${pro.telephone.replace(/\s/g, '')}`}
              className="mt-2 inline-block font-titre text-lg font-bold text-vert underline underline-offset-4">
              {pro.telephone}
            </a>
            <p className="mt-1 text-xs text-graphite">Direct, sans intermédiaire — vous parlez au prestataire.</p>
          </div>
        )}

        <p className="mt-8 border-t border-pierre-sombre pt-4 text-center text-xs leading-relaxed text-graphite">
          Vous êtes conciergerie ? Ces intervenants attendent vos missions —{' '}
          <Link href="/conciergerie" className="font-semibold text-vert underline underline-offset-2">la maison vous attend</Link>.
        </p>
      </section>
    </main>
  );
}
