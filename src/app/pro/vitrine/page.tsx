'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { appeller, réduirePhoto } from '@/lib/appels';
import { entêteSession } from '@/lib/auth';
import { CATÉGORIES } from '@/lib/format';

// ═══════════════════════════════════════════════════════════════════
// MA VITRINE (01/12) — la boutique du prestataire : enseigne,
// métiers, villes, présentation, téléphone, photos. LE GESTE DE
// PUBLICATION est le sien (règle n°1) : posée, l'annuaire la porte
// au monde et les conciergeries la trouvent. Rien ne vit sans lui.
// ═══════════════════════════════════════════════════════════════════

type Vitrine = {
  nom: string; enseigne: string | null; metiers: string[]; villes: string[];
  presentation: string | null; telephone: string | null;
  slug: string | null; vitrine_photos: string[]; vitrine_publique: boolean;
};

const CLÉS = CATÉGORIES.filter((c) => !['mission', 'incident'].includes(c.cle));
const URL_PHOTOS = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '') + '/storage/v1/object/public/preuves/';

export default function PageVitrine() {
  const [vitrine, setVitrine] = useState<Vitrine | null>(null);
  const [enseigne, setEnseigne] = useState('');
  const [metiers, setMetiers] = useState<string[]>([]);
  const [villes, setVilles] = useState('');
  const [presentation, setPresentation] = useState('');
  const [telephone, setTelephone] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [publique, setPublique] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [attente, setAttente] = useState(false);

  const charger = useCallback(async () => {
    try {
      const d = await appeller<{ vitrine: Vitrine | null }>('/api/pro/vitrine', undefined, 'GET');
      const v = d.vitrine;
      if (v) {
        setEnseigne(v.enseigne ?? v.nom ?? '');
        setMetiers(v.metiers ?? []);
        setVilles((v.villes ?? []).join(', '));
        setPresentation(v.presentation ?? '');
        setTelephone(v.telephone ?? '');
        setPhotos(v.vitrine_photos ?? []);
        setPublique(Boolean(v.vitrine_publique));
      }
      setVitrine(v);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'session');
    }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const villesListe = () => villes.split(',').map((v) => v.trim()).filter(Boolean).slice(0, 12);
  const basculerMétier = (cle: string) =>
    setMetiers((m) => (m.includes(cle) ? m.filter((x) => x !== cle) : m.length < 8 ? [...m, cle] : m));

  async function enregistrer(e?: React.FormEvent) {
    e?.preventDefault();
    setAttente(true); setErreur(null); setMessage(null);
    try {
      await appeller('/api/pro/vitrine', {
        action: 'enregistrer',
        enseigne: enseigne.trim(), metiers, villes: villesListe(),
        presentation, telephone,
      });
      setMessage('✓ Enregistré — votre vitrine respire.');
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'échec');
    } finally { setAttente(false); }
  }

  async function publier() {
    // Le geste qui compte : on enregistre d'abord (jamais une vitrine
    // creuse), puis la publication pose le slug.
    setAttente(true); setErreur(null); setMessage(null);
    try {
      await enregistrer();
      const d = await appeller<{ slug: string }>('/api/pro/vitrine', { action: 'publier' });
      setPublique(true);
      setMessage(`✓ Votre vitrine VIT — elle attend à /prestataire/${d.slug} et dans l'annuaire.`);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'échec');
    } finally { setAttente(false); }
  }

  async function dépublier() {
    setAttente(true); setErreur(null);
    try {
      await appeller('/api/pro/vitrine', { action: 'depublier' });
      setPublique(false);
      setMessage('Vitrine retirée de l\'annuaire — elle dort, rien ne se perd.');
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'échec');
    } finally { setAttente(false); }
  }

  async function ajouterPhoto(fichier: File | null) {
    if (!fichier) return;
    setAttente(true); setErreur(null);
    try {
      const { blob } = await réduirePhoto(fichier);
      const form = new FormData();
      form.set('fichier', blob, 'vitrine.jpg');
      const r = await fetch('/api/pro/vitrine/photo', { method: 'POST', headers: await entêteSession(), body: form });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.erreur ?? 'échec');
      setPhotos((p) => [...p, j.chemin]);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'échec');
    } finally { setAttente(false); }
  }

  async function retirerPhoto(chemin: string) {
    setAttente(true); setErreur(null);
    try {
      await appeller('/api/pro/vitrine/photo', { chemin }, 'DELETE');
      setPhotos((p) => p.filter((c) => c !== chemin));
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'échec');
    } finally { setAttente(false); }
  }

  if (erreur === 'session' && !vitrine) {
    return (
      <div className="carte-preuve mx-auto mt-6 max-w-xl p-6 text-center">
        <p className="text-sm text-graphite">Votre session s&apos;est refermée —{' '}
          <Link href="/connexion" className="font-semibold text-vert underline underline-offset-2">reconnectez-vous</Link>.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl pb-6">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="font-titre text-xl font-bold text-vert">Ma vitrine</h1>
        <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${publique ? 'bg-vermillon/10 text-vermillon' : 'bg-pierre-sombre text-graphite'}`}>
          {publique ? '● EN LIGNE' : 'HORS LIGNE'}
        </span>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-graphite">
        C&apos;est votre boutique dans l&apos;annuaire — les conciergeries de vos villes la
        cherchent. La mise en ligne est <strong className="text-vert">votre geste</strong>, la sortie aussi.
      </p>

      <form onSubmit={enregistrer} className="mt-4 grid gap-3">
        <div className="carte-preuve p-5">
          <label className="block text-sm font-bold text-vert" htmlFor="v-enseigne">Nom ou enseigne</label>
          <input id="v-enseigne" value={enseigne} onChange={(e) => setEnseigne(e.target.value)}
            placeholder="Ménage du Diamant"
            className="mt-1.5 w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-base outline-none focus:border-vert" />

          <p className="mt-4 text-sm font-bold text-vert">Vos métiers</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {CLÉS.map((c) => (
              <button key={c.cle} type="button" onClick={() => basculerMétier(c.cle)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${metiers.includes(c.cle) ? 'bg-vert text-white' : 'border-[1.5px] border-vert/25 bg-white text-vert hover:border-vert'}`}>
                {c.label}
              </button>
            ))}
          </div>

          <label className="mt-4 block text-sm font-bold text-vert" htmlFor="v-villes">Vos villes (virgules)</label>
          <input id="v-villes" value={villes} onChange={(e) => setVilles(e.target.value)}
            placeholder="Les Trois-Îlets, Le Diamant, Fort-de-France"
            className="mt-1.5 w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-base outline-none focus:border-vert" />

          <label className="mt-4 block text-sm font-bold text-vert" htmlFor="v-tel">Téléphone (vitrine publique)</label>
          <input id="v-tel" value={telephone} onChange={(e) => setTelephone(e.target.value)}
            placeholder="0696 12 34 56"
            className="mt-1.5 w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-base outline-none focus:border-vert" />
        </div>

        <div className="carte-preuve p-5">
          <label className="block text-sm font-bold text-vert" htmlFor="v-pres">Votre présentation</label>
          <textarea id="v-pres" value={presentation} onChange={(e) => setPresentation(e.target.value)} rows={5}
            maxLength={2000}
            placeholder="Depuis 8 ans, je remets les villas du Diamant impeccablement — linge, vitres, finitions. Sur demande, je pose les photos de chaque passage."
            className="mt-1.5 w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-base outline-none focus:border-vert" />
        </div>

        <div className="carte-preuve p-5">
          <p className="text-sm font-bold text-vert">Les photos ({photos.length}/8)</p>
          <p className="mt-0.5 text-xs text-graphite">Votre travail vu — c&apos;est lui qui rassure.</p>
          {!!photos.length && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {photos.map((p) => (
                <div key={p} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={URL_PHOTOS + p} alt="Photo de la vitrine"
                    className="h-24 w-full rounded-conteneur object-cover" />
                  <button type="button" onClick={() => retirerPhoto(p)}
                    className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-vermillon text-xs font-bold text-white shadow-carte">✕</button>
                </div>
              ))}
            </div>
          )}
          {photos.length < 8 && (
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-vert px-4 py-2 text-sm font-semibold text-vert transition hover:bg-vert/5">
              + Ajouter une photo
              <input type="file" accept="image/*" className="hidden"
                onChange={(e) => { ajouterPhoto(e.target.files?.[0] ?? null); e.target.value = ''; }} />
            </label>
          )}
        </div>

        {(message || erreur) && (
          <p className={`text-sm ${erreur ? 'text-vermillon' : 'text-vert'}`}>{erreur ?? message}</p>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={attente}
            className="rounded-full border-[1.5px] border-vert px-5 py-3 font-titre text-sm font-semibold text-vert transition hover:bg-vert/5 disabled:opacity-50">
            Enregistrer
          </button>
          {publique ? (
            <button type="button" onClick={dépublier} disabled={attente}
              className="rounded-full border-[1.5px] border-vermillon px-5 py-3 font-titre text-sm font-semibold text-vermillon transition hover:bg-vermillon/5 disabled:opacity-50">
              Retirer de l&apos;annuaire
            </button>
          ) : (
            <button type="button" onClick={publier} disabled={attente}
              className="rounded-full bg-vermillon px-5 py-3 font-titre text-sm font-semibold text-white shadow-carte transition hover:opacity-92 disabled:opacity-50">
              Mettre ma vitrine en ligne
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
