// ═══════════════════════════════════════════════════════════════════
// LE COURRIEL DE LA MAISON (01/12) — la voix de noreply@joblive.app,
// par Resend en fetch direct (pas de paquet — le patron de RésaCap).
// PRINCIPE : une lettre qui rate ne bloque JAMAIS le geste — silence
// et log, la conversation vit dans l'app, le courriel ne fait que
// prévenir.
// ═══════════════════════════════════════════════════════════════════

export async function écrireLettre(params: {
  vers: string;
  objet: string;
  html: string;
  répondÀ?: string;
}): Promise<void> {
  const cle = process.env.RESEND_API_KEY;
  if (!cle) {
    console.log(`[courriel] (sans clé) → ${params.vers} | ${params.objet}`);
    return;
  }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cle}`,
        ...(params.répondÀ ? { 'Reply-To': params.répondÀ } : {}),
      },
      body: JSON.stringify({
        from: `JOBLIVE <${process.env.EMAIL_FROM ?? 'noreply@joblive.app'}>`,
        to: [params.vers],
        subject: params.objet,
        html: params.html,
      }),
    });
    if (!r.ok) console.log(`[courriel] resend ${r.status} — ${params.objet}`);
  } catch {
    console.log(`[courriel] réseau muet — ${params.objet}`);
  }
}

const enveloppe = (titre: string, corps: string, pied: string) => `
  <div style="font-family:ui-sans-serif,system-ui;background:#F4F5F3;padding:24px">
    <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:24px;padding:28px">
      <p style="margin:0;font-size:11px;letter-spacing:.2em;color:#D9381E;font-weight:700">JOBLIVE — LE TRAVAIL VU EN DIRECT</p>
      <h2 style="margin:12px 0 0;color:#123F3D;font-size:20px">${titre}</h2>
      <div style="margin-top:14px;color:#191C1B;font-size:14px;line-height:1.6">${corps}</div>
      <p style="margin:18px 0 0;border-top:1px solid #E2E4DE;padding-top:12px;color:#5A6563;font-size:12px">${pied}</p>
    </div>
  </div>`;

/** Une nouvelle demande tombe dans la zone d'un prestataire. */
export function lettreDemandeDansLaZone(params: {
  vers: string; enseigne: string; metier: string; ville: string; titre: string; url: string;
}) {
  return écrireLettre({
    vers: params.vers,
    objet: `Une demande ${params.metier} à ${params.ville} — votre zone`,
    html: enveloppe(
      'Une demande vient de tomber dans votre zone',
      `Une conciergerie cherche un intervenant <b>${params.metier}</b> à <b>${params.ville}</b> :<br>« ${params.titre} »<br><br>Les premiers à répondre sont souvent les choisis.`,
      `Répondre avec votre devis : <a href="${params.url}" style="color:#123F3D;font-weight:700">${params.url}</a>`,
    ),
  });
}

/** Un prestataire a répondu à la demande d'une conciergerie. */
export function lettreDevisReçu(params: {
  vers: string; enseigne: string; montant: string | null; titre: string; url: string;
}) {
  return écrireLettre({
    vers: params.vers,
    objet: `${params.enseigne} a répondu à votre demande${params.montant ? ` — ${params.montant}` : ''}`,
    html: enveloppe(
      `${params.enseigne} a répondu`,
      `À votre demande « ${params.titre} »${params.montant ? `, proposition : <b>${params.montant}</b>` : ''}.<br>Comparez, choisissez — et la mission naît toute seule.`,
      `Voir les réponses : <a href="${params.url}" style="color:#123F3D;font-weight:700">${params.url}</a>`,
    ),
  });
}

/** LE devis accepté — la mission naît, le lien /m attend. */
export function lettreDevisChoisi(params: {
  vers: string; enseigne: string; titre: string; montant: string | null; jeton: string; url: string;
}) {
  return écrireLettre({
    vers: params.vers,
    objet: `Votre devis est accepté — votre mission vous attend`,
    html: enveloppe(
      'Votre devis est accepté ✓',
      `« ${params.titre} »${params.montant ? ` — <b>${params.montant}</b>` : ''}.<br>La mission est née : acceptez-la, faites vos gestes, posez les photos — la conciergerie et le propriétaire voient tout.`,
      `Votre mission : <a href="${params.url}/m/${params.jeton}" style="color:#123F3D;font-weight:700">${params.url}/m/${params.jeton}</a>`,
    ),
  });
}
