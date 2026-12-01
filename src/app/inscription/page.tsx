'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getSupabase } from '@/lib/supabase';
import { entêteSession } from '@/lib/auth';
import { CATÉGORIES } from '@/lib/format';

// ═══════════════════════════════════════════════════════════════════
// L'INSCRIPTION PRESTATAIRE (01/12, le chemin inversé de la vision
// JOBZON) — LA PORTE NEUVE, sans garde : les prestataires (ménage,
// jardin, piscine, petits travaux) entrent librement, pendant que la
// porte conciergerie (/connexion) reste verrouillée au pont RésaCap.
// Trois gestes : l'email, les métiers, les villes (LA VILLE plutôt
// que le rayon — gravé). Le lien magique part ; au retour, la
// NAISSANCE pose la famille prestataire et la vitrine attend sa
// plume. Gratuit — c'est eux qu'on conquiert.
// ═══════════════════════════════════════════════════════════════════

const CLÉS = CATÉGORIES.filter((c) => !['mission', 'incident'].includes(c.cle));

export default function Inscription() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [enseigne, setEnseigne] = useState('');
  const [metiers, setMetiers] = useState<string[]>([]);
  const [villes, setVilles] = useState('');
  const [envoyé, setEnvoyé] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [attente, setAttente] = useState(false);
  const [naissance, setNaissance] = useState(false);

  // Le brouillon survit au voyage du lien magique (la boîte mail peut
  // prendre son temps) : il se garde au coffre du navigateur.
  useEffect(() => {
    try {
      const gardé = localStorage.getItem('inscription:prestataire');
      if (gardé) {
        const j = JSON.parse(gardé);
        setEmail(j.email ?? ''); setEnseigne(j.enseigne ?? '');
        setMetiers(j.metiers ?? []); setVilles(j.villes ?? '');
      }
    } catch { /* coffre fermé */ }
  }, []);

  // Session vivante (retour du lien magique) → LA NAISSANCE puis la
  // vitrine. Le pro naît prestataire AVANT tout autre geste.
  useEffect(() => {
    let sb: ReturnType<typeof getSupabase>;
    try { sb = getSupabase(); } catch { return; }
    const naître = async () => {
      setNaissance(true);
      let brouillon: { enseigne?: string; metiers?: string[]; villes?: string[] } = {};
      try { brouillon = JSON.parse(localStorage.getItem('inscription:prestataire') ?? '{}'); } catch { /* vide */ }
      const r = await fetch('/api/prestataire/naissance', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(await entêteSession()) },
        body: JSON.stringify({
          enseigne: brouillon.enseigne ?? enseigne,
          metiers: brouillon.metiers ?? metiers,
          villes: brouillon.villes ?? villesTexte(),
        }),
      }).catch(() => null);
      const j = await r?.json().catch(() => null);
      try { localStorage.removeItem('inscription:prestataire'); } catch { /* déjà vide */ }
      if (!r?.ok || !j?.ok) setErreur(j?.erreur ?? 'La naissance a échoué — réessayez dans un instant.');
      else router.replace('/pro/vitrine');
    };
    const { data: écoute } = sb.auth.onAuthStateChange((évènement, session) => {
      if (évènement === 'SIGNED_IN' && session) naître();
    });
    sb.auth.getSession().then(({ data }) => { if (data.session) naître(); });
    return () => écoute.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const villesTexte = () =>
    villes.split(',').map((v) => v.trim()).filter(Boolean).slice(0, 12);

  const basculerMétier = (cle: string) =>
    setMetiers((m) => (m.includes(cle) ? m.filter((x) => x !== cle) : m.length < 8 ? [...m, cle] : m));

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    if (!metiers.length) { setErreur('Choisissez au moins un métier — c\'est lui que les conciergeries cherchent.'); return; }
    if (!villesTexte().length) { setErreur('Dites au moins une ville — c\'est elle qui fabrique votre page.'); return; }
    setAttente(true);
    try {
      // LE BROUILLON se garde AVANT le départ (le lien peut traîner).
      try {
        localStorage.setItem('inscription:prestataire', JSON.stringify({
          email: email.trim(), enseigne: enseigne.trim(), metiers, villes: villesTexte(),
        }));
      } catch { /* coffre fermé : la naissance relira le formulaire */ }
      // PAS DE GARDE — la porte neuve est libre (la conciergerie garde
      // la sienne, scellée au pont RésaCap).
      const { error } = await getSupabase().auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/inscription` },
      });
      if (error) throw error;
      setEnvoyé(true);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'L\'envoi a échoué');
    } finally {
      setAttente(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-pierre px-5 py-10">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 block text-center">
          <span className="mx-auto flex items-center justify-center gap-3">
            <img src="/logo-job.png" alt="JOBLIVE" className="h-14 w-auto" />
            <span className="align-middle font-titre text-2xl font-bold tracking-[0.14em] text-vert">JOBLIVE</span>
          </span>
        </Link>

        <div className="carte-preuve p-7">
          {naissance ? (
            <div className="text-center">
              <p className="horodatage text-xs font-semibold tracking-widest text-vermillon">NAISSANCE</p>
              <h1 className="mt-2 font-titre text-xl font-bold text-vert">Votre vitrine s&apos;ouvre…</h1>
              {erreur && <p className="mt-3 text-sm text-vermillon">{erreur}</p>}
            </div>
          ) : envoyé ? (
            <div className="text-center">
              <p className="horodatage text-xs font-semibold tracking-widest text-vermillon">VOYANT ALLUMÉ</p>
              <h1 className="mt-2 font-titre text-xl font-bold text-vert">Regardez votre boîte mail</h1>
              <p className="mt-3 text-sm leading-relaxed text-graphite">
                Le lien magique part vers <strong className="text-vert">{email}</strong>. Un clic, et votre
                vitrine naît — vos métiers et vos villes sont gardés, rien à retaper.
              </p>
            </div>
          ) : (
            <form onSubmit={envoyer}>
              <h1 className="font-titre text-xl font-bold text-vert">Votre vitrine gratuite</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-graphite">
                Ménage, jardin, piscine, petits travaux — posez votre vitrine : les conciergeries
                de votre ville la cherchent déjà. <strong className="text-vert">Gratuit, aucune carte.</strong>
              </p>

              <label className="mt-5 block text-sm font-bold text-vert" htmlFor="email">Email professionnel</label>
              <input
                id="email" type="email" required autoComplete="email"
                value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="marie@menage-diamant.fr"
                className="mt-1.5 w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3.5 text-base outline-none transition focus:border-vert focus:ring-[3px] focus:ring-vert/10"
              />

              <label className="mt-4 block text-sm font-bold text-vert" htmlFor="enseigne">
                Votre nom ou enseigne <span className="font-normal text-graphite">(facultatif)</span>
              </label>
              <input
                id="enseigne" value={enseigne} onChange={(e) => setEnseigne(e.target.value)}
                placeholder="Ménage du Diamant"
                className="mt-1.5 w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3.5 text-base outline-none transition focus:border-vert focus:ring-[3px] focus:ring-vert/10"
              />

              <p className="mt-4 text-sm font-bold text-vert">Vos métiers</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CLÉS.map((c) => (
                  <button
                    key={c.cle} type="button" onClick={() => basculerMétier(c.cle)}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${metiers.includes(c.cle) ? 'bg-vert text-white shadow-carte' : 'border-[1.5px] border-vert/25 bg-white text-vert hover:border-vert'}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <label className="mt-4 block text-sm font-bold text-vert" htmlFor="villes">
                Vos villes — séparées par des virgules
              </label>
              <input
                id="villes" value={villes} onChange={(e) => setVilles(e.target.value)}
                placeholder="Les Trois-Îlets, Le Diamant, Fort-de-France"
                className="mt-1.5 w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3.5 text-base outline-none transition focus:border-vert focus:ring-[3px] focus:ring-vert/10"
              />

              {erreur && <p className="mt-3 text-sm text-vermillon">{erreur}</p>}
              <button
                type="submit" disabled={attente}
                className="mt-5 w-full rounded-full bg-vert py-3.5 font-titre text-base font-semibold text-white shadow-carte transition hover:opacity-92 disabled:opacity-50"
              >
                {attente ? 'Envoi…' : 'Créer ma vitrine — gratuit'}
              </button>
              <p className="mt-3 text-center text-xs text-graphite">
                Déjà inscrit ou conciergerie ?{' '}
                <Link href="/connexion" className="font-semibold text-vert underline underline-offset-2">La connexion</Link>
              </p>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-graphite">
          La vitrine vit à l&apos;annuaire :{' '}
          <Link href="/annuaire" className="font-semibold text-vert underline underline-offset-2">voir qui s&apos;y trouve déjà</Link>
        </p>
      </div>
    </main>
  );
}
