// Small proxy between the ReconEasy / FleetBuddy apps and the Anthropic API.
// It keeps the API key off the client and only serves people signed in to the apps.
const MODEL = 'claude-sonnet-4-6';
const MAX_TOKENS = 600;
const MAX_BODY_BYTES = 8 * 1024 * 1024;

const json = (data, status, origin) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin, Vary: 'Origin' },
});

// The token must be a live Google token that was issued to *our* OAuth client.
async function signedInEmail(request, env) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (!token) return null;
  const r = await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(token));
  if (!r.ok) return null;
  const info = await r.json();
  if (info.aud !== env.GOOGLE_CLIENT_ID || info.email_verified !== 'true') return null;
  return (info.email || '').toLowerCase() || null;
}

export default {
  async fetch(request, env) {
    const origin = env.ALLOWED_ORIGIN;
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      } });
    }
    if (request.method !== 'POST') return json({ error: { message: 'Method not allowed' } }, 405, origin);
    if (request.headers.get('Origin') !== origin) return json({ error: { message: 'Not allowed' } }, 403, origin);
    if (!env.ANTHROPIC_API_KEY || !env.ALLOWED_EMAILS) return json({ error: { message: 'Worker is not configured' } }, 500, origin);

    try {
      const email = await signedInEmail(request, env);
      const allowed = env.ALLOWED_EMAILS.toLowerCase().split(',').map(e => e.trim());
      if (!email || !allowed.includes(email)) return json({ error: { message: 'Sign in with an approved account' } }, 401, origin);

      const raw = await request.text();
      if (raw.length > MAX_BODY_BYTES) return json({ error: { message: 'That file is too large' } }, 413, origin);
      const body = JSON.parse(raw);

      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: MODEL, max_tokens: Math.min(Number(body.max_tokens) || MAX_TOKENS, MAX_TOKENS), messages: body.messages }),
      });
      return json(await r.json(), r.status, origin);
    } catch (err) {
      return json({ error: { message: 'Could not process that request' } }, 500, origin);
    }
  },
};
