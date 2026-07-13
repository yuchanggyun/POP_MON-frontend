import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { deleteSession } from '../../../lib/ospWorkLog.mjs';
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'POST only' }); return; }
  try { res.status(200).json(await deleteSession(req.body || {})); }
  catch (e: any) { res.status(500).json({ ok: false, error: e?.message || 'error' }); }
}
