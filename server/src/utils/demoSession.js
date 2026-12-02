import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { WorkflowError } from '../services/workflowEngine.js';

const secret = process.env.SISRI_SESSION_SECRET || randomBytes(32);
const sign = (encoded) => createHmac('sha256', secret).update(encoded).digest('base64url');

export function createDemoToken(user) {
  const encoded = Buffer.from(JSON.stringify({ id: user.id })).toString('base64url');
  return `sisri-demo.${encoded}.${sign(encoded)}`;
}

export function sessionActorId(req) {
  const match = /^Bearer sisri-demo\.([\w-]+)\.([\w-]+)$/.exec(req.get('Authorization') || '');
  if (match) {
    const [, payload, signature] = match;
    const expected = Buffer.from(sign(payload));
    const actual = Buffer.from(signature);
    if (actual.length === expected.length && timingSafeEqual(actual, expected)) {
      return JSON.parse(Buffer.from(payload, 'base64url').toString()).id;
    }
  }
  throw new WorkflowError(401, 'Masuk kembali untuk melakukan tindakan majelis');
}
