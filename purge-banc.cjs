// PURGE DU RÉSIDUEL BANC (24/11) — pro banc+…@joblive.test, son mandat
// Villa Oscar, son intervention, ses 2 preuves (storage compris), son
// user auth. Usage : node purge-banc.cjs
const fs = require('fs');
const ENV = fs.readFileSync('.env.local', 'utf8');
const env = (k) => (ENV.match(new RegExp('^' + k + '=(?:[^=\\n]*)', 'm')) || [''])[0]?.split('=').slice(1).join('=').trim();
const URL = env('NEXT_PUBLIC_SUPABASE_URL');
const SERVICE = env('SUPABASE_SERVICE_ROLE_KEY');
const DB = env('DATABASE_URL');
const { Client } = require('pg');

(async () => {
  const c = new Client({ connectionString: DB });
  await c.connect();

  const pro = (await c.query("SELECT id, email FROM pros WHERE email LIKE 'banc+%'")).rows[0];
  if (!pro) { console.log('déjà purgé'); await c.end(); return; }
  const mids = (await c.query('SELECT id FROM mandats WHERE pro_id = $1', [pro.id])).rows.map(r => r.id);
  const iids = (await c.query('SELECT id FROM interventions WHERE mandat_id = ANY($1::uuid[])', [mids])).rows.map(r => r.id);
  const preuves = iids.length
    ? (await c.query('SELECT chemin FROM preuves WHERE intervention_id = ANY($1::uuid[])', [iids])).rows
    : [];
  console.log('À purger : pro', pro.id, '| mandats', mids.length, '| interventions', iids.length, '| preuves', preuves.length);

  for (const p of preuves) {
    const r = await fetch(URL + '/storage/v1/object/preuves/' + encodeURIComponent(p.chemin), {
      method: 'DELETE',
      headers: { apikey: SERVICE, authorization: 'Bearer ' + SERVICE },
    });
    console.log('  storage', p.chemin, '→', r.status);
  }

  const del = async (lbl, sql, params) => {
    const r = await c.query(sql, params);
    console.log('  ' + lbl + ':', r.rowCount, 'supprimée(s)');
  };
  await del('reactions', 'DELETE FROM reactions WHERE mandat_id = ANY($1::uuid[]) OR intervention_id = ANY($2::uuid[])', [mids, iids]);
  await del('preuves', 'DELETE FROM preuves WHERE intervention_id = ANY($1::uuid[])', [iids]);
  await del('interventions', 'DELETE FROM interventions WHERE id = ANY($1::uuid[])', [iids]);
  await del('mandats', 'DELETE FROM mandats WHERE pro_id = $1', [pro.id]);
  await del('pros', 'DELETE FROM pros WHERE id = $1', [pro.id]);

  const au = await fetch(URL + '/auth/v1/admin/users/' + pro.id, {
    method: 'DELETE',
    headers: { apikey: SERVICE, authorization: 'Bearer ' + SERVICE },
  });
  console.log('  auth user →', au.status, au.status === 200 ? '(supprimé)' : '(404 = déjà absent)');

  const reste = (await c.query('SELECT count(*)::int AS n FROM pros')).rows[0].n;
  console.log('VÉRIFICATION — pros restants :', reste);
  await c.end();
})().catch(e => { console.error('ERREUR :', e.message); process.exit(1); });
