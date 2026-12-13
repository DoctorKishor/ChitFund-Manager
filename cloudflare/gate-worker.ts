import { handleGateRequest, type D1DatabaseLike } from './gate-core';

interface GateWorkerEnv {
  ASSETS: {
    fetch(req: Request): Promise<Response>;
  };
  LOCK_STATE_DB?: D1DatabaseLike;
}

const worker = {
  async fetch(request: Request, env: GateWorkerEnv): Promise<Response> {
    return handleGateRequest(request, env.LOCK_STATE_DB, (req) => env.ASSETS.fetch(req));
  },
};

export default worker;
