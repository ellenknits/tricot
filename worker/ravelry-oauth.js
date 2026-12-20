/*
 * Cloudflare Worker « tricot-ravelry » : garde le secret client Ravelry.
 * Il ne fait qu'échanger le code de connexion (ou le jeton de renouvellement) contre des jetons.
 * Il ne stocke rien et ne voit aucune donnée de tricot.
 *
 * Variables à régler dans Cloudflare (Settings > Variables and Secrets) :
 *   RAVELRY_CLIENT_ID      (texte)  identifiant de l'appli OAuth 2.1 Ravelry
 *   RAVELRY_CLIENT_SECRET  (secret) secret de l'appli OAuth 2.1 Ravelry
 *   ORIGINE                (texte)  https://ellenknits.github.io
 */
const TOKEN = 'https://auth.ravelry.com/oauth2/token';

export default {
  async fetch(req, env) {
    const origine = env.ORIGINE || 'https://ellenknits.github.io';
    const cors = {'Access-Control-Allow-Origin': origine, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin'};
    const rep = (obj, status = 200) => new Response(JSON.stringify(obj), {status, headers: {...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store'}});
    if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    if (req.headers.get('Origin') && req.headers.get('Origin') !== origine) return rep({error: 'origin'}, 403);

    const {pathname} = new URL(req.url);
    if (req.method === 'GET' && pathname === '/config') return rep({client_id: env.RAVELRY_CLIENT_ID});
    if (req.method !== 'POST' || (pathname !== '/token' && pathname !== '/refresh')) return rep({error: 'not_found'}, 404);

    let b; try { b = await req.json(); } catch (e) { return rep({error: 'bad_json'}, 400); }
    const form = pathname === '/token'
      ? {grant_type: 'authorization_code', code: b.code, code_verifier: b.code_verifier, redirect_uri: b.redirect_uri}
      : {grant_type: 'refresh_token', refresh_token: b.refresh_token};
    if (Object.values(form).some(v => typeof v !== 'string' || !v)) return rep({error: 'missing'}, 400);
    // Seule adresse de retour acceptée : celle de l'appli
    if (form.redirect_uri && !form.redirect_uri.startsWith(origine + '/')) return rep({error: 'redirect_uri'}, 400);

    const r = await fetch(TOKEN, {method: 'POST',
      headers: {'Authorization': 'Basic ' + btoa(env.RAVELRY_CLIENT_ID + ':' + env.RAVELRY_CLIENT_SECRET), 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json'},
      body: new URLSearchParams(form)});
    const j = await r.json().catch(() => ({error: 'ravelry'}));
    if (!r.ok) return rep({error: j.error || 'ravelry'}, r.status >= 500 ? 502 : 400);
    return rep({access_token: j.access_token, refresh_token: j.refresh_token, expires_in: j.expires_in, scope: j.scope});
  },
};
