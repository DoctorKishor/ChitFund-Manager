import { handleGateRequest, type D1DatabaseLike } from '../../cloudflare/gate-core';

interface PagesContextLike {
  request: Request;
  env: {
    LOCK_STATE_DB?: D1DatabaseLike;
  };
  next: () => Promise<Response>;
}

export async function onRequestGet(context: PagesContextLike): Promise<Response> {
  return handleGateRequest(context.request, context.env.LOCK_STATE_DB, context.next);
}
