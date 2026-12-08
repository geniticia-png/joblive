'use client';

import QRCode from 'qrcode';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getSupabase } from '@/lib/supabase';
import { appeller } from '@/lib/appels';
import { CATÉGORIES, heure } from '@/lib/format';
import { Icône, P_CLE } from '@/lib/icones';
import { BlocBiendispo } from './bloc-biendispo';
import type {
  BienBiendispoAnnuaire,
  BienBiendispoSnap,
  RubriqueLivret,
} from '@/lib/livret-biendispo';

// LES MANDATS — le lien vivant pro ↔ client. Chaque mandat porte :
// ses codes d'accès (mortels : révocables, expirant à la fin), et LA
// DOSE — quelles catégories se diffusent, si le chrono se montre.
// La transparence est l'outil du pro, pas son procureur.

type Code = { id: string; code: string; expire_le: string | null; revoque_le: string | null; vu_le: string | null };
// (23/11) LA FICHE PORTE SON HISTOIRE — ses mandats et leurs codes
// (l'historique client, le registre de la conciergerie).
type MandatFiche = { id: string; lieu: string; debut: string | null; fin: string | null; statut: string; codes: Code[] };
type Fiche = { id: string; nom: string; type: string; telephone: string | null; mandats?: MandatFiche[] };
type UnitéResacap = { id: string; slug: string; nom: string };
type FraisFixe = { libelle: string; montant: number; base: 'sejour' | 'mois' };
type Mandat = {
  id: string; client_nom: string; lieu: string; client_tel: string | null; client_type: string | null; statut: string;
  debut: string | null; fin: string | null;
  categories_diffusees: string[] | null; chrono_visible: boolean;
  unit_resacap: UnitéResacap | null; saison_visible: boolean;
  commission_pct: number | null; frais_fixes: FraisFixe[] | null; revenus_visible: boolean;
  bien_biendispo: BienBiendispoSnap | null;
  livret_proprietaire_visible: boolean;
  livret_proprietaire_rubriques: RubriqueLivret[] | null;
  livret_intervenant_visible: boolean;
  livret_intervenant_rubriques: RubriqueLivret[] | null;
  codes: Code[];
};

function codeAffiché(nu: string) {
  return nu.length === 6 ? `${nu.slice(0, 3)}-${nu.slice(3)}` : nu;
}

// La recherche d'hébergement — insensible à la casse ET aux accents
// (« frangipanier » trouve « Villa Frangipanier ») : 70 biens se
// cherchent par le nom, jamais en scrollant.
function filtrerUnites(unites: UnitéResacap[], q: string): UnitéResacap[] {
  const plat = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const aiguille = plat(q.trim());
  if (!aiguille) return unites;
  return unites.filter((u) => plat(u.nom).includes(aiguille));
}

export function MandatsClient() {
  const router = useRouter();
  const [mandats, setMandats] = useState<Mandat[] | null>(null);
  const [création, setCréation] = useState(false);
  const [form, setForm] = useState({ lieu: '', debut: '', fin: '' });
  const [fiches, setFiches] = useState<Fiche[]>([]);
  const [ficheChoisie, setFicheChoisie] = useState<string | null>(null); // id de fiche, ou 'nouveau'
  const [ficheOuverte, setFicheOuverte] = useState<string | null>(null); // (23/11) l'histoire dépliée
  const [nouveau, setNouveau] = useState({ nom: '', type: 'regulier', tel: '' });
  const [enVent, setEnVent] = useState(false);
  const [partagé, setPartagé] = useState<string | null>(null);
  const [doseOuverte, setDoseOuverte] = useState<string | null>(null);
  const [qrOuvert, setQrOuvert] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  // LE BIEN RÉSACAP (21/11) — l'annuaire (email du compte), le lierre
  // par mandat, la dose de saison.
  const [emailResacap, setEmailResacap] = useState<string | null>(null);
  const [emailSaisi, setEmailSaisi] = useState('');
  const [bienOuvert, setBienOuvert] = useState<string | null>(null);
  const [unites, setUnites] = useState<UnitéResacap[] | null>(null);
  const [unitesErreur, setUnitesErreur] = useState<string | null>(null);
  const [unitesEnVent, setUnitesEnVent] = useState(false);
  const [recherche, setRecherche] = useState('');
  const [changerEmail, setChangerEmail] = useState(false);
  // LE BIEN BIENDISPO (08/12) — livret d'accueil partagé par cible et rubrique.
  const [emailBiendispo, setEmailBiendispo] = useState<string | null>(null);
  const [biensBiendispoCache, setBiensBiendispoCache] = useState<BienBiendispoAnnuaire[] | null>(null);

  const charger = useCallback(async () => {
    try {
      const d = await appeller<{ mandats: Mandat[] }>('/api/pro/accueil', undefined, 'GET');
      setMandats(d.mandats);
      const f = await appeller<{ clients: Fiche[] }>('/api/clients', undefined, 'GET');
      setFiches(f.clients);
    } catch (e) {
      if (e instanceof Error && e.message === 'session') {
        await getSupabase().auth.signOut().catch(() => {});
        router.replace('/connexion');
      } else setErreur('Le chargement a échoué');
    }
  }, [router]);

  useEffect(() => { charger(); }, [charger]);

  // l'annuaire RésaCap + Biendispo du pro (posé une fois)
  useEffect(() => {
    appeller<{ email_resacap: string | null }>('/api/pro/resacap', undefined, 'GET')
      .then((d) => setEmailResacap(d.email_resacap)).catch(() => {});
    appeller<{ email_biendispo: string | null }>('/api/pro/biendispo', undefined, 'GET')
      .then((d) => setEmailBiendispo(d.email_biendispo)).catch(() => {});
  }, []);

  async function chargerUnites() {
    setUnitesEnVent(true); setUnitesErreur(null);
    try {
      const r = await appeller<{ unites: UnitéResacap[] }>('/api/pro/resacap', { action: 'unites' });
      setUnites(r.unites ?? []);
      if ((r.unites ?? []).length === 0) setUnitesErreur('Aucun hébergement sur ce compte RésaCap.');
    } catch (e) {
      setUnitesErreur(e instanceof Error ? e.message : 'RésaCap ne répond pas');
    } finally { setUnitesEnVent(false); }
  }

  async function ouvrirBien(m: Mandat) {
    if (bienOuvert === m.id) { setBienOuvert(null); return; }
    setBienOuvert(m.id); setUnites(null); setUnitesErreur(null); setRecherche('');
    if (emailResacap) await chargerUnites();
  }

  async function poserEmail() {
    if (!emailSaisi.trim()) return;
    await appeller('/api/pro/resacap', { action: 'email', email: emailSaisi.trim() }).catch(() => {});
    setEmailResacap(emailSaisi.trim());
    setChangerEmail(false);
    await chargerUnites();
  }

  async function lierBien(m: Mandat, u: UnitéResacap | null) {
    await appeller('/api/pro/resacap', { action: 'lier', mandat_id: m.id, unit: u })
      .catch(() => setErreur('Le lien a échoué'));
    setBienOuvert(null);
    await charger();
  }

  async function basculerSaison(m: Mandat, visible: boolean) {
    await appeller('/api/pro/resacap', { action: 'saison-visible', mandat_id: m.id, visible }).catch(() => {});
    await charger();
  }

  // LE MODÈLE DE REVENUS (21/11, brique ③ de la saison) — la
  // négociation du propriétaire vit ici : commission + frais fixes
  // composites, ADDITIFS. Le propriétaire voit le résultat, jamais
  // les règles — la marge de la conciergerie ne se montre pas.
  function BlocRevenus({ m }: { m: Mandat }) {
    const [commission, setCommission] = useState(m.commission_pct != null ? String(m.commission_pct) : '');
    const [frais, setFrais] = useState<FraisFixe[]>(m.frais_fixes ?? []);
    const [enVent, setEnVent] = useState(false);
    useEffect(() => {
      setCommission(m.commission_pct != null ? String(m.commission_pct) : '');
      setFrais(m.frais_fixes ?? []);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [m.id]);

    async function enregistrer(visible?: boolean) {
      setEnVent(true);
      try {
        await appeller('/api/pro/resacap', {
          action: 'revenus', mandat_id: m.id,
          commission_pct: commission.trim() === '' ? null : Number(commission.replace(',', '.')),
          frais_fixes: frais,
          visible: visible ?? m.revenus_visible,
        });
        await charger();
      } catch { setErreur('L\u2019enregistrement a échoué'); }
      finally { setEnVent(false); }
    }

    return (
      <div className="mt-3 rounded-carte border border-pierre-sombre bg-white p-3.5">
        <p className="text-xs font-bold uppercase tracking-wide text-vert">Les revenus du propriétaire — votre négociation</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            value={commission}
            onChange={(e) => setCommission(e.target.value)}
            inputMode="decimal"
            placeholder="20"
            aria-label="Commission en pourcentage"
            className="w-20 rounded-champ border border-pierre-sombre bg-white px-3 py-2 text-sm outline-none focus:border-vert"
          />
          <span className="text-sm text-graphite">% du chiffre d&apos;affaires (commission)</span>
        </div>
        {frais.map((f, i) => (
          <div key={i} className="mt-2 flex items-center gap-1.5">
            <input
              value={f.libelle}
              onChange={(e) => setFrais(frais.map((x, j) => j === i ? { ...x, libelle: e.target.value } : x))}
              placeholder="Forfait gestion"
              aria-label="Libellé du frais fixe"
              className="min-w-0 flex-1 rounded-champ border border-pierre-sombre bg-white px-2.5 py-2 text-sm outline-none focus:border-vert"
            />
            <input
              value={String(f.montant)}
              onChange={(e) => setFrais(frais.map((x, j) => j === i ? { ...x, montant: Number(e.target.value.replace(',', '.')) || 0 } : x))}
              inputMode="decimal"
              placeholder="50"
              aria-label="Montant du frais fixe"
              className="w-20 rounded-champ border border-pierre-sombre bg-white px-2.5 py-2 text-sm outline-none focus:border-vert"
            />
            <button
              onClick={() => setFrais(frais.map((x, j) => j === i ? { ...x, base: x.base === 'mois' ? 'sejour' : 'mois' } : x))}
              className="shrink-0 rounded-full bg-pierre px-2.5 py-2 text-[11px] font-bold text-vert"
            >
              {f.base === 'mois' ? 'par mois' : 'par séjour'}
            </button>
            <button
              onClick={() => setFrais(frais.filter((_, j) => j !== i))}
              aria-label="Retirer ce frais fixe"
              className="shrink-0 px-1 text-sm font-bold text-vermillon"
            >
              ✕
            </button>
          </div>
        ))}
        <button
          onClick={() => setFrais([...frais, { libelle: '', montant: 0, base: 'mois' }])}
          className="mt-2 text-xs font-bold text-vert"
        >
          + ajouter un frais fixe
        </button>
        <button
          onClick={() => enregistrer()}
          disabled={enVent}
          className="mt-3 w-full rounded-full bg-vert py-2.5 text-xs font-bold text-white transition hover:opacity-92 disabled:opacity-40"
        >
          {enVent ? 'Enregistrement…' : 'Enregistrer le modèle'}
        </button>
        <label className="mt-3 flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-encre">
            Partager les revenus au propriétaire
            <span className="block text-[11px] font-normal text-graphite">
              Revenu net = chiffre d&apos;affaires − dépenses du bien − vos frais — il voit le résultat, jamais vos règles
            </span>
          </span>
          <input type="checkbox" checked={m.revenus_visible}
            onChange={(e) => enregistrer(e.target.checked)}
            className="h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-pierre-sombre transition checked:bg-vert relative after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition checked:after:translate-x-5" />
        </label>
      </div>
    );
  }

  async function créer() {
    setEnVent(true);
    try {
      // la fiche : choisie parmi les siennes, ou née maintenant
      // (l'étape ① de la vision : régulier ou occasionnel)
      let id = ficheChoisie;
      let nom = '';
      let tel = '';
      if (id === 'nouveau') {
        if (!nouveau.nom.trim()) { setEnVent(false); return; }
        const r = await appeller<{ client: Fiche }>('/api/clients', { action: 'creer', nom: nouveau.nom.trim(), type: nouveau.type, telephone: nouveau.tel.trim() });
        id = r.client.id; nom = r.client.nom; tel = r.client.telephone ?? '';
      } else if (id) {
        const fiche = fiches.find((f) => f.id === id);
        if (!fiche) { setEnVent(false); return; }
        nom = fiche.nom; tel = fiche.telephone ?? '';
      } else { setEnVent(false); return; }
      await appeller('/api/mandats', { action: 'creer', client_id: id, client_nom: nom, client_tel: tel, ...form });
      setForm({ lieu: '', debut: '', fin: '' });
      setFicheChoisie(null);
      setNouveau({ nom: '', type: 'regulier', tel: '' });
      setCréation(false);
      await charger();
    } catch { setErreur('La création a échoué'); }
    finally { setEnVent(false); }
  }

  async function générerCode(mandatId: string) {
    await appeller('/api/codes', { action: 'generer', mandat_id: mandatId }).catch(() => setErreur('La génération a échoué'));
    await charger();
  }

  // LE QR DE LA REMISE DES CLÉS — le pro montre, le propriétaire scanne,
  // son journal s'ouvre. (Dessiné dans un canvas au moment de l'ouverture.)
  function dessinerQR(code: string) {
    const canvas = document.getElementById('qr-' + code) as HTMLCanvasElement | null;
    if (!canvas) return;
    QRCode.toCanvas(canvas, `${window.location.origin}/j/${code}`, {
      width: 240, margin: 1, color: { dark: '#123F3D', light: '#F4F5F3' },
    }).catch(() => {});
  }

  async function révoquer(codeId: string) {
    if (!confirm('Révoquer ce code ? Le lien du client cesse de fonctionner sur l\'heure.')) return;
    await appeller('/api/codes', { action: 'revoquer', id: codeId }).catch(() => {});
    await charger();
  }

  async function régler(mandat: Mandat, maj: Partial<{ categories_diffusees: string[] | null; chrono_visible: boolean }>) {
    await appeller('/api/mandats', { action: 'regler', id: mandat.id, ...maj }).catch(() => {});
    await charger();
  }

  async function terminer(mandatId: string) {
    if (!confirm('Terminer le mandat ? Ses codes d\'accès meurent avec lui.')) return;
    await appeller('/api/mandats', { action: 'terminer', id: mandatId }).catch(() => {});
    await charger();
  }

  // LE PARTAGE QUI PARLE — le propriétaire reçoit un message, jamais
  // une URL nue : le feuilleton arrive avec ses explications. Mobile :
  // la feuille native de partage (SMS, WhatsApp…) ; sinon le message
  // se copie, lien dedans.
  function messagePour(c: Code) {
    const lien = `${window.location.origin}/j/${c.code}`;
    const fin = c.expire_le ? new Date(c.expire_le).toLocaleDateString('fr-FR') : null;
    return `Bonjour, suivez le travail en direct chez vous — chaque passage arrive en photos horodatées : ${lien}${fin ? ` (jusqu'au ${fin})` : ''}`;
  }

  async function partager(c: Code) {
    const texte = messagePour(c);
    try {
      if (navigator.share) { await navigator.share({ title: 'JOBLIVE', text: texte }); return; }
    } catch { return; } // feuille fermée par le pro — rien à faire
    navigator.clipboard?.writeText(texte).then(() => {
      setPartagé(c.code);
      setTimeout(() => setPartagé(null), 1800);
    }).catch(() => {});
  }

  function lienSMS(m: Mandat, c: Code) {
    const nu = (m.client_tel ?? '').replace(/[^+\d]/g, '');
    return `sms:${nu}?&body=${encodeURIComponent(messagePour(c))}`;
  }

  const actifs = mandats?.filter((m) => m.statut === 'actif') ?? [];
  const passés = mandats?.filter((m) => m.statut !== 'actif') ?? [];

  return (
    <main className="min-h-screen pb-24">
      <header className="bg-vert-nuit px-5 pt-5 pb-6">
        <div className="mx-auto flex max-w-2xl items-start justify-between gap-4">
          <div>
            <Link href="/pro" className="text-xs font-semibold text-pierre/60">← Journal</Link>
            <h1 className="mt-2 font-titre text-2xl font-bold text-pierre">Mandats &amp; codes</h1>
            <p className="text-sm text-pierre/60">Chaque client, son mandat — chaque mandat, ses codes mortels.</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-2 pt-1">
            <img src="/logo-job-nuit.png" alt="JOBLIVE" className="h-6 w-auto" />
            <span className="font-titre text-xs font-semibold tracking-[0.18em] text-pierre opacity-80">JOBLIVE</span>
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-5">
        {erreur && <p className="mt-4 rounded-champ bg-vermillon-voile px-4 py-3 text-sm text-vermillon">{erreur}</p>}

        <button
          onClick={() => setCréation(!création)}
          className="mt-5 w-full rounded-full border-[1.5px] border-vert py-3 font-titre text-base font-semibold text-vert transition hover:bg-vert-voile"
        >
          {création ? 'Fermer' : '+ Nouveau mandat'}
        </button>

        {création && (
          <div className="carte-preuve mt-3 space-y-3 p-5">
            <div>
              <p className="text-sm font-bold text-vert">Le client</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {fiches.map((f) => (
                  <button key={f.id} type="button"
                    onClick={() => setFicheChoisie(ficheChoisie === f.id ? null : f.id)}
                    className={`rounded-full border px-3.5 py-2 text-sm font-semibold transition ${ficheChoisie === f.id ? 'border-vert bg-vert text-white' : 'border-pierre-sombre bg-white text-vert hover:bg-vert-voile'}`}>
                    {f.nom}{f.type === 'regulier' ? ' ●' : ' ○'}
                  </button>
                ))}
                <button type="button"
                  onClick={() => setFicheChoisie(ficheChoisie === 'nouveau' ? null : 'nouveau')}
                  className={`rounded-full border px-3.5 py-2 text-sm font-semibold transition ${ficheChoisie === 'nouveau' ? 'border-vert bg-vert text-white' : 'border-dashed border-vert bg-white text-vert hover:bg-vert-voile'}`}>
                  + Nouveau client
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-graphite">● régulier · ○ occasionnel — la fiche vit, les mandats s'y rattachent.</p>
              {ficheChoisie === 'nouveau' && (
                <div className="mt-3 space-y-3 rounded-carte bg-pierre p-3.5">
                  <input
                    value={nouveau.nom}
                    onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })}
                    placeholder="M. et Mme Rossignol"
                    aria-label="Nom du nouveau client"
                    className="w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-base outline-none focus:border-vert"
                  />
                  <div className="flex gap-2">
                    {([['regulier', '● Régulier'], ['occasionnel', '○ Occasionnel']] as const).map(([cle, label]) => (
                      <button key={cle} type="button"
                        onClick={() => setNouveau({ ...nouveau, type: cle })}
                        className={`flex-1 rounded-full border px-3 py-2 text-sm font-semibold transition ${nouveau.type === cle ? 'border-vert bg-vert text-white' : 'border-pierre-sombre bg-white text-vert'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                  <input
                    value={nouveau.tel}
                    onChange={(e) => setNouveau({ ...nouveau, tel: e.target.value })}
                    placeholder="Téléphone (optionnel)"
                    aria-label="Téléphone du nouveau client"
                    className="w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-base outline-none focus:border-vert"
                  />
                </div>
              )}
            </div>
            <div>
              <label className="block text-sm font-bold text-vert" htmlFor="lieu">Le lieu</label>
              <input
                id="lieu"
                value={form.lieu}
                onChange={(e) => setForm({ ...form, lieu: e.target.value })}
                placeholder="Studio Les Pins, Sainte-Maxime"
                className="mt-1 w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-base outline-none focus:border-vert focus:ring-[3px] focus:ring-vert/10"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-vert" htmlFor="debut">Début</label>
                <input id="debut" type="date" value={form.debut} onChange={(e) => setForm({ ...form, debut: e.target.value })}
                  className="mt-1 w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3 outline-none focus:border-vert" />
              </div>
              <div>
                <label className="block text-sm font-bold text-vert" htmlFor="fin">Fin (le code meure ce soir-là)</label>
                <input id="fin" type="date" value={form.fin} onChange={(e) => setForm({ ...form, fin: e.target.value })}
                  className="mt-1 w-full rounded-champ border border-pierre-sombre bg-white px-4 py-3 outline-none focus:border-vert" />
              </div>
            </div>
            <button onClick={créer} disabled={enVent || !ficheChoisie || (ficheChoisie === 'nouveau' && !nouveau.nom.trim())}
              className="w-full rounded-full bg-vert py-3.5 font-titre text-base font-semibold text-white transition hover:opacity-92 disabled:opacity-40">
              {enVent ? 'Création…' : 'Ouvrir le mandat'}
            </button>
          </div>
        )}

        {/* LES MANDATS ACTIFS */}
        {!mandats && <p className="mt-8 text-center text-sm text-graphite">Chargement…</p>}
        {mandats && actifs.length === 0 && !création && (
          <p className="mt-6 rounded-carte bg-white px-4 py-5 text-center text-sm text-graphite">
            Aucun mandat actif. Le premier client attend sa ligne.
          </p>
        )}

        {actifs.map((m) => (
          <section key={m.id} className="carte-preuve mt-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-titre text-lg font-bold text-vert">{m.client_nom} <span className={`ml-1 rounded-full px-2 py-0.5 align-middle text-[10px] font-bold ${m.client_type === 'regulier' ? 'bg-vert text-white' : 'bg-vert-voile text-vert'}`}>{m.client_type === 'regulier' ? 'RÉGULIER' : 'OCCASIONNEL'}</span></h2>
                <p className="truncate text-sm text-graphite">{m.lieu}</p>
                {(m.debut || m.fin) && (
                  <p className="horodatage mt-0.5 text-xs text-graphite">
                    {m.debut ? new Date(m.debut).toLocaleDateString('fr-FR') : '…'} → {m.fin ? new Date(m.fin).toLocaleDateString('fr-FR') : 'sans fin'}
                  </p>
                )}
              </div>
              <button onClick={() => terminer(m.id)} className="shrink-0 rounded-full bg-vert-voile px-3 py-1.5 text-xs font-bold text-vert transition hover:bg-vermillon-voile hover:text-vermillon">
                Terminer
              </button>
            </div>

            {/* LES CODES — mortels par nature */}
            <div className="mt-4 rounded-carte bg-pierre p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-vert"><Icône d={P_CLE} taille={16} /> Codes d&apos;accès client</p>
                <button onClick={() => générerCode(m.id)} className="rounded-full bg-vert px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-92">+ Générer</button>
              </div>
              {m.codes.length === 0 && <p className="mt-2 text-xs text-graphite">Aucun code — le journal du client est fermé.</p>}
              {m.codes.map((c) => {
                const mort = !!c.revoque_le || (!!c.expire_le && new Date(c.expire_le) < new Date());
                return (
                  <div key={c.id} className={`mt-2 rounded-champ bg-white px-3 py-2.5 ${mort ? 'opacity-50' : ''}`}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="horodatage text-lg font-bold tracking-[0.12em] text-vert">{codeAffiché(c.code)}</p>
                      <div className="flex gap-2">
                        {!mort && (
                          <button onClick={() => partager(c)} className="rounded-full bg-vert px-3 py-1 text-xs font-bold text-white transition hover:opacity-92">
                            {partagé === c.code ? 'copié ✓' : 'envoyer'}
                          </button>
                        )}
                        {!mort && m.client_tel && (
                          <a href={lienSMS(m, c)} className="rounded-full bg-vert-voile px-3 py-1 text-xs font-bold text-vert">
                            SMS
                          </a>
                        )}
                        {!mort && (
                          <button onClick={() => { setQrOuvert(qrOuvert === c.code ? null : c.code); setTimeout(() => dessinerQR(c.code), 30); }} className="rounded-full bg-vert-voile px-3 py-1 text-xs font-bold text-vert">
                            QR
                          </button>
                        )}
                        {!mort && (
                          <button onClick={() => révoquer(c.id)} className="rounded-full bg-vermillon-voile px-3 py-1 text-xs font-bold text-vermillon">révoquer</button>
                        )}
                      </div>
                    </div>
                    <p className="horodatage mt-0.5 text-[10px] text-graphite">
                      {mort ? 'mort —' : ''} {c.revoque_le ? `révoqué le ${new Date(c.revoque_le).toLocaleDateString('fr-FR')}` : c.expire_le ? `expire le ${new Date(c.expire_le).toLocaleDateString('fr-FR')} à minuit` : 'sans expiration'}
                      {c.vu_le && !mort ? ` · vu par le client à ${heure(c.vu_le)}` : ''}
                    </p>
                    {qrOuvert === c.code && !mort && (
                      <div className="mt-3 rounded-carte bg-pierre p-4 text-center">
                        <canvas id={'qr-' + c.code} className="mx-auto rounded-champ" />
                        <p className="mt-2 text-xs leading-relaxed text-graphite">
                          La remise des clés&nbsp;: le propriétaire scanne, son journal s&apos;ouvre.<br />
                          <span className="horodatage text-[10px] text-vert">{`${typeof window !== 'undefined' ? window.location.origin : ''}/j/${c.code}`}</span>
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* LE BIEN RÉSACAP — la saison du propriétaire (21/11) :
                le calendrier, les nuitées, les canaux — la réponse est
                déjà là, la conciergerie n'est plus dérangée. */}
            <div className="mt-3 rounded-carte bg-pierre p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-vert">Le bien RésaCap — la saison du propriétaire</p>
              {m.unit_resacap ? (
                <>
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-champ bg-white px-3 py-2.5">
                    <p className="min-w-0 truncate text-sm font-semibold text-encre">{m.unit_resacap.nom}</p>
                    <button onClick={() => lierBien(m, null)} className="shrink-0 text-xs font-bold text-vermillon">délier</button>
                  </div>
                  <label className="mt-3 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-encre">
                      La saison sur la page du propriétaire
                      <span className="block text-[11px] font-normal text-graphite">calendrier des réservations · nuitées vendues · supports de vente</span>
                    </span>
                    <input type="checkbox" checked={m.saison_visible}
                      onChange={(e) => basculerSaison(m, e.target.checked)}
                      className="h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-pierre-sombre transition checked:bg-vert relative after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition checked:after:translate-x-5" />
                  </label>
                  <BlocRevenus m={m} />
                </>
              ) : bienOuvert === m.id ? (
                <div className="mt-2">
                  {!emailResacap || changerEmail ? (
                    <>
                      <p className="text-xs leading-relaxed text-graphite">L&apos;email de votre compte RésaCap — vos hébergements apparaîtront ici (il ne quitte jamais votre serveur).</p>
                      <div className="mt-2 flex gap-2">
                        <input
                          value={emailSaisi}
                          onChange={(e) => setEmailSaisi(e.target.value)}
                          placeholder="conciergerie@exemple.fr"
                          aria-label="Email du compte RésaCap"
                          className="min-w-0 flex-1 rounded-champ border border-pierre-sombre bg-white px-3 py-2 text-sm outline-none focus:border-vert"
                        />
                        <button onClick={poserEmail} disabled={!emailSaisi.trim()}
                          className="shrink-0 rounded-full bg-vert px-4 py-2 text-xs font-bold text-white transition hover:opacity-92 disabled:opacity-40">
                          Chercher
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-xs text-graphite">Vos hébergements RésaCap : <span className="font-semibold">{emailResacap}</span></p>
                        <button onClick={() => { setChangerEmail(true); setEmailSaisi(emailResacap); }} className="shrink-0 text-xs font-bold text-vert">changer</button>
                      </div>
                      {unitesEnVent && <p className="mt-2 text-xs text-graphite">Chargement…</p>}
                      {unitesErreur && <p className="mt-2 text-xs text-vermillon">{unitesErreur}</p>}
                      {unites && unites.length > 8 && (
                        <>
                          <input
                            value={recherche}
                            onChange={(e) => setRecherche(e.target.value)}
                            placeholder="Rechercher un hébergement…"
                            aria-label="Rechercher un hébergement"
                            className="mt-2 w-full rounded-champ border border-pierre-sombre bg-white px-3 py-2.5 text-sm outline-none focus:border-vert"
                          />
                          <p className="mt-1 text-[11px] text-graphite">
                            {filtrerUnites(unites, recherche).length} sur {unites.length} hébergements
                          </p>
                        </>
                      )}
                      {unites && filtrerUnites(unites, recherche).slice(0, 8).map((u) => (
                        <button key={u.id} onClick={() => lierBien(m, u)}
                          className="mt-2 block w-full truncate rounded-champ border border-pierre-sombre bg-white px-3 py-2.5 text-left text-sm font-semibold text-vert transition hover:bg-vert-voile">
                          {u.nom}
                        </button>
                      ))}
                      {unites && filtrerUnites(unites, recherche).length > 8 && (
                        <p className="mt-1 text-[11px] text-graphite">Affinez la recherche — les 8 premiers s&apos;affichent.</p>
                      )}
                    </>
                  )}
                  <button onClick={() => setBienOuvert(null)} className="mt-2 w-full py-1 text-xs font-bold text-graphite">annuler</button>
                </div>
              ) : (
                <button onClick={() => ouvrirBien(m)}
                  className="mt-2 w-full rounded-full border border-vert py-2 text-xs font-bold text-vert transition hover:bg-vert-voile">
                  + Suivre un bien RésaCap
                </button>
              )}
            </div>

            {/* LE BIEN BIENDISPO — livret d'accueil paramétrable (08/12) */}
            <BlocBiendispo
              mandat={m}
              emailInitial={emailBiendispo}
              biensCache={biensBiendispoCache}
              onBiensCharges={(biens, email) => {
                setBiensBiendispoCache(biens);
                setEmailBiendispo(email);
              }}
              onChange={charger}
            />

            {/* LA DOSE */}
            <button onClick={() => setDoseOuverte(doseOuverte === m.id ? null : m.id)} className="mt-3 w-full py-2 text-sm font-bold text-vert transition hover:text-vermillon">
              {doseOuverte === m.id ? 'fermer la transparence ▲' : 'régler la transparence ▼'}
            </button>
            {doseOuverte === m.id && (
              <div className="mt-1 rounded-carte border border-pierre-sombre bg-white p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-vert">Ce que le client voit</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {CATÉGORIES.map((c) => {
                    const tout = m.categories_diffusees === null;
                    const actif = tout || m.categories_diffusees!.includes(c.cle);
                    return (
                      <button key={c.cle}
                        onClick={() => {
                          const tout = m.categories_diffusees === null;
                          const actuelles = tout ? CATÉGORIES.map((x) => x.cle) : [...m.categories_diffusees!];
                          const prochain = actif ? actuelles.filter((x) => x !== c.cle) : [...actuelles, c.cle];
                          régler(m, { categories_diffusees: prochain.length === 0 ? [] : prochain });
                        }}
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${actif ? 'border-vert bg-vert text-white' : 'border-pierre-sombre bg-white text-graphite'}`}>
                        {c.label} {actif ? '✓' : ''}
                      </button>
                    );
                  })}
                </div>
                {m.categories_diffusees !== null && m.categories_diffusees.length === 0 && (
                  <p className="mt-2 text-xs text-vermillon">Le client ne voit RIEN — la fermeture totale est un choix, pas un accident.</p>
                )}
                <label className="mt-4 flex items-center justify-between">
                  <span className="text-sm font-semibold text-encre">Le chrono se montre au client</span>
                  <input type="checkbox" checked={m.chrono_visible}
                    onChange={(e) => régler(m, { chrono_visible: e.target.checked })}
                    className="h-6 w-11 cursor-pointer appearance-none rounded-full bg-pierre-sombre transition checked:bg-vert relative after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition checked:after:translate-x-5" />
                </label>
              </div>
            )}
          </section>
        ))}

        {/* LES PASSÉS — pliés, honorés */}
        {passés.length > 0 && (
          <section className="mt-6">
            <h2 className="font-titre text-sm font-bold uppercase tracking-wide text-graphite">Mandats passés</h2>
            {passés.map((m) => (
              <div key={m.id} className="mt-2 rounded-carte border border-pierre-sombre bg-white/60 px-4 py-3 opacity-70">
                <p className="font-titre text-sm font-bold text-vert">{m.client_nom}{m.lieu ? ` · ${m.lieu}` : ''}</p>
                <p className="text-xs text-graphite">mandat terminé</p>
              </div>
            ))}
          </section>
        )}

        {/* ══ (23/11) VOS CLIENTS — le registre : chaque fiche et son
            histoire (mandats, codes), dépliable. Un clic préselectionne
            la fiche pour un nouveau mandat — « Mme Perrin revient ». ══ */}
        {fiches.length > 0 && (
          <section className="mt-8">
            <h2 className="font-titre text-sm font-bold uppercase tracking-wide text-vert">Vos clients ({fiches.length})</h2>
            <p className="mt-1 text-xs text-graphite">L&apos;histoire de chacun — un clic prépare son prochain mandat.</p>
            {fiches.map((f) => {
              const histoire = f.mandats ?? [];
              const ouverte = ficheOuverte === f.id;
              return (
                <div key={f.id} className={`mt-2 rounded-carte border bg-white px-4 py-3 ${ouverte ? 'border-vert' : 'border-pierre-sombre'}`}>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => { setFicheOuverte(ouverte ? null : f.id); if (!ouverte) { setCréation(true); setFicheChoisie(f.id); window.scrollTo({ top: 0, behavior: 'smooth' }); } }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      title="Préparer un mandat pour ce client"
                    >
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide ${f.type === 'regulier' ? 'bg-vert text-white' : 'bg-vert-voile text-vert'}`}>
                        {f.type === 'regulier' ? '● RÉGULIER' : '○ OCCASIONNEL'}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-titre text-sm font-bold text-encre">{f.nom}</span>
                      <span className="horodatage shrink-0 text-[10px] text-graphite">
                        {histoire.length} mandat{histoire.length > 1 ? 's' : ''}
                      </span>
                    </button>
                    <button
                      onClick={() => setFicheOuverte(ouverte ? null : f.id)}
                      aria-label="L'histoire de ce client"
                      className="shrink-0 rounded-full bg-pierre px-3 py-1.5 text-xs font-bold text-vert transition hover:bg-vert-voile"
                    >
                      {ouverte ? 'replier ▲' : 'histoire ▼'}
                    </button>
                  </div>
                  {f.telephone && (
                    <a href={`tel:${f.telephone.replace(/[^+\d]/g, '')}`} className="mt-1 inline-block text-xs font-semibold text-vert">
                      {f.telephone}
                    </a>
                  )}
                  {ouverte && (
                    <div className="mt-3 space-y-2">
                      {histoire.length === 0 ? (
                        <p className="text-xs text-graphite">Aucun mandat pour l&apos;instant — le premier attend sa fiche.</p>
                      ) : histoire.map((md) => {
                        const vivant = md.statut === 'actif';
                        const code = md.codes?.[0];
                        const codeMort = code && (code.revoque_le || (code.expire_le && new Date(code.expire_le) < new Date()));
                        return (
                          <div key={md.id} className={`rounded-champ px-3.5 py-2.5 ${vivant ? 'bg-vert-voile' : 'bg-pierre'}`}>
                            <div className="flex items-center justify-between gap-2">
                              <span className={`font-titre text-sm font-bold ${vivant ? 'text-vert' : 'text-graphite'}`}>
                                {md.lieu || '—'}
                              </span>
                              <span className={`text-[10px] font-bold tracking-wide ${vivant ? 'text-vert' : 'text-graphite'}`}>
                                {vivant ? 'VIVANT' : 'TERMINÉ'}
                              </span>
                            </div>
                            <p className="horodatage mt-0.5 text-[10px] text-graphite">
                              {[md.debut, md.fin].filter(Boolean).map((d) => new Date(d!).toLocaleDateString('fr-FR')).join(' → ')}
                              {code && ` · code ${codeAffiché(code.code)}${codeMort ? ' (mort)' : ' (vivant)'}`}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
