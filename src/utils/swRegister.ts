export interface SwRegisterEnv {
  readyState: string;
  addEventListener: (type: 'load', listener: () => void) => void;
  removeEventListener: (type: 'load', listener: () => void) => void;
  register: (scriptUrl: string) => unknown;
  scriptUrl?: string;
}

const DEFAULT_SW_SCRIPT_URL = '/sw.js';

/**
 * Registers the service worker immediately when the document has already loaded
 * (e.g. when mounted asynchronously after MasterLockGate resolves), or waits
 * for the window 'load' event otherwise. Returns a cleanup function.
 */
export function registerServiceWorkerWhenReady(env: SwRegisterEnv): () => void {
  const scriptUrl = env.scriptUrl ?? DEFAULT_SW_SCRIPT_URL;

  if (env.readyState === 'complete') {
    env.register(scriptUrl);
    return () => {};
  }

  let settled = false;

  const onLoad = () => {
    if (settled) return;
    settled = true;
    env.removeEventListener('load', onLoad);
    env.register(scriptUrl);
  };

  env.addEventListener('load', onLoad);

  return () => {
    if (settled) return;
    settled = true;
    env.removeEventListener('load', onLoad);
  };
}
