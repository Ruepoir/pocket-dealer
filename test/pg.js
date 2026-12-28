/* A throwaway Postgres in memory, set up like Supabase, with our schema loaded. */
const fs = require('fs'), path = require('path');
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');

async function openDb() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`create schema extensions; create extension pgcrypto with schema extensions;
    create role anon; create role authenticated; create role service_role; grant usage on schema public, extensions to anon, authenticated;`);
  for (const file of ['schema.sql', '002-suspend.sql', '003-games.sql', '004-ai-poker.sql', '005-more-cosmetics.sql', '006-social.sql', '008-third-cosmetics.sql', '009-store.sql', '010-tab.sql', '011-champion.sql', '012-send.sql', '013-topup.sql', '014-titles.sql']) await db.exec(fs.readFileSync(path.join(__dirname, '..', 'supabase', file), 'utf8'));
  const sql = async text => (await db.query(text)).rows;
  /* Calls a function the way the REST API does: by argument name, as the anon role. */
  async function rpc(fn, args = {}) {
    if (!/^[a-z_]+$/.test(fn)) throw new Error('bad function name');
    const names = Object.keys(args).filter(k => /^p_[a-z_]+$/.test(k));
    const values = names.map(k => args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]);
    const call = `select public.${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
    return db.transaction(async tx => { await tx.exec('set local role anon'); return (await tx.query(call, values)).rows[0].r; });
  }
  return { rpc, sql, db };
}
module.exports = { openDb };
