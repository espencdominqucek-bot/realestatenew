import { put, list, del } from '@vercel/blob';

const PREFIX = 'estatereach/history-';

export default async function handler(req, res) {
  const pw = process.env.APP_PASSWORD;
  if (!pw || !process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(500).json({ error: 'not configured' });
  }
  if (req.headers['x-app-password'] !== pw) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  res.setHeader('cache-control', 'no-store');
  try {
    if (req.method === 'GET') {
      const { blobs } = await list({ prefix: PREFIX });
      if (!blobs.length) return res.status(200).json({ data: [], updated: 0 });
      const latest = [...blobs].sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))[0];
      const j = await (await fetch(latest.url, { cache: 'no-store' })).json();
      return res.status(200).json({ data: j.data || [], updated: j.updated || 0 });
    }
    if (req.method === 'PUT') {
      const data = req.body && req.body.data;
      if (!Array.isArray(data)) return res.status(400).json({ error: 'data must be an array' });
      const updated = Date.now();
      const { blobs: old } = await list({ prefix: PREFIX });
      await put(`${PREFIX}${updated}.json`, JSON.stringify({ updated, data }), {
        access: 'public',
        contentType: 'application/json',
        addRandomSuffix: true,
      });
      if (old.length) await del(old.map((b) => b.url));
      return res.status(200).json({ ok: true, updated });
    }
    if (req.method === 'DELETE') {
      const url = req.body && req.body.url;
      if (typeof url !== 'string' || !/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/estatereach\//i.test(url)) {
        return res.status(400).json({ error: 'bad url' });
      }
      await del(url);
      return res.status(200).json({ ok: true });
    }
    res.setHeader('allow', 'GET, PUT, DELETE');
    return res.status(405).end();
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
}
