# JOBLIVE — AUTH : les trois portes et le tuyau Resend

> Écrit le 24/11, le jour de la soudure. La chaîne complète est
> PROUVÉE en prod : lien magique tiré, reçu chez Hostinger, cliqué,
> `/pro` ouvert. Le chantier né des mésaventures RésaCap (SMTP
> Supabase par défaut : plafonné, mojibake, liens morts) — la cause
> est éteinte à la racine pour la maison.

---

## 1. LES TROIS PORTES (l'architecture gravée)

| La porte | Qui | Le mécanisme | La boîte mail ? |
|---|---|---|---|
| `/connexion` | LE PRO | magic link Supabase (`signInWithOtp`) | oui — la seule, et rarement |
| `/j` | LE CLIENT | le code (J7B-492), sans compte, révocable, expirant | **jamais** |
| `/m/[jeton]` | L'INTERVENANT | le jeton signé | **jamais** |

La doctrine tient : **la porte à fort volume (le client) ne touche
jamais la boîte**. Le pro n'y passe qu'à la première venue — la
session Supabase persiste (refresh token). Le SMS/WhatsApp du code
client reste un geste manuel du pro au pilote (l'automatisation —
Twiliou & cie — est une autre journée).

## 2. LA SOUDURE RESEND (24/11)

**Le domaine** : `joblive.app` — le domaine du PWA (le lien part de
joblive.app et atterrit sur joblive.app). Région `eu-west-1` (UE).
Chemin de retour `send`. **Suivi des clics et ouverture DÉSACTIVÉS** :
le seul lien de l'email d'auth est le magic link — il ne se réécrit
jamais ; et la maison horodate le travail, pas la lecture des mails
(RGPD, doctrine).

**Les DNS posés chez Hostinger** (tous vérifiés vivants le 24/11) :

| Enregistrement | Type réel | Nom | Cible |
|---|---|---|---|
| DKIM | TXT | `resend._domainkey` | la clé publique `p=MIGf…` |
| SPF (aligné) | CNAME | `rsend` | `rsend-euw1.forge.rmta.net` |
| Chemin de retour | CNAME | `send` | `send.forge.rmta.net` |
| DMARC | TXT | `_dmarc` | `v=DMARC1; p=none;` |

**Le SMTP dans Supabase** (projet dédié `lzeqgzigvjtbkfmrdggn` →
Authentication → SMTP Settings) :

```
Host: smtp.resend.com · Port: 587
Username: resend          ← littéralement « resend », pas un email
Password: la clé API Resend (re_…)
Sender name: JOBLIVE · Sender email: noreply@joblive.app
```

**Le Site URL** (Authentication → URL Configuration) :
`https://joblive.app` — le geste de 30 secondes dormait depuis la
note du 19/11 (« il ne sert que de repli ») ; le repli décide où
atterrissent liens morts et erreurs — plus de localhost fantôme.
Les Redirect URLs (`joblive.app/**`, `localhost:3023` pour le banc)
restent intouchées — prouvées par la sonde du 19/11.

## 3. LES PIÈGES GRAVÉS (pour ne plus mordre)

1. **L'interface Resend francisée affiche « SMS » pour TXT** (et
   « FPS » pour SPF) — bug de traduction. Chez Hostinger : SMS = TXT.
2. **Le username SMTP est « resend »** — piège classique.
3. **Le OTP meurt en 1 heure** — un lien se clique frais, ou il
   retourne en être tiré un autre.
4. **L'API lit `redirect_to` en PARAMÈTRE D'URL, pas dans le corps**
   (leçon du 24/11 : un lien né sans adresse retombe sur le Site
   URL). L'app, elle, passe toujours `emailRedirectTo` — supabase-js
   soudure propre.
5. **`admin@resacap.fr` est une boîte Hostinger** (MX
   `mx1.hostinger.com`) — la « central mail » de l'app RésaCap ne
   voit que l'Inbound (`c-…@inbound.resacap.fr`) : elle ne verra
   JAMAIS un magic link.
6. **Pas de boîte @joblive.app** — `noreply@joblive.app` est une
   adresse d'expédition, pas une boîte (aucun MX à la racine, voulu).
   Le jour d'une vraie adresse humaine : sur `joblive.fr`, le visage
   commercial — jamais deux SPF sur un même domaine (fusionner en
   un seul enregistrement si un jour ça se produit).

## 4. LA PREUVE DU 24/11 (le récit)

Lien tiré à la machine (`POST /auth/v1/otp?redirect_to=…`) → email
reçu chez Hostinger, expéditeur **JOBLIVE** `<noreply@joblive.app>`
→ clic → `joblive.app/connexion#access_token=…&type=magiclink` →
session captée → **`/pro` ouvert**. Premier voyage complet du magic
link par le SMTP soudé — le banc n'avait testé que par mot de passe
jusque-là (la sonde du 19/11 était admin, pas voyage réel).

*(La relance de test : garder la clé API Resend dans le dashboard
Supabase — jamais dans le `.env` de l'app, qui ne parle pas à Resend.
Le jour d'emails transactionnels envoyés par l'app elle-même (v2),
alors seulement `RESEND_API_KEY` + `EMAIL_FROM` au `.env` — le
patron de `notifs.ts` chez la mère.)*
