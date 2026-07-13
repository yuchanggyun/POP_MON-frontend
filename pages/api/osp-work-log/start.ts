import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { startSession } from '../../../lib/ospWorkLog.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'POST only' }); return; }
  try {
    const result = await startSession(req.body || {});
    res.status(200).json(result);
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'error' });
  }
}
