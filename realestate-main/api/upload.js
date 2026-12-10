import { handleUpload } from '@vercel/blob/client';

export default async function handler(req, res) {
  const pw = process.env.APP_PASSWORD;
  if (!pw || !process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(500).json({ error: 'not configured' });
  }
  try {
    const json = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (clientPayload !== pw) throw new Error('unauthorized');
        if (!pathname.startsWith('estatereach/')) throw new Error('bad path');
        return {
          allowedContentTypes: ['image/*', 'video/*'],
          maximumSizeInBytes: 500 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {},
    });
    return res.status(200).json(json);
  } catch (e) {
    return res.status(400).json({ error: String((e && e.message) || e) });
  }
}
