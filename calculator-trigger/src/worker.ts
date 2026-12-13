import { handleCalcEval, type CalcSecretEnv, type D1DatabaseLike } from './calc-core.ts';
import {
  buildCalculatorHtml,
  buildCalculatorIconSvg,
  buildCalculatorManifest,
  buildCalculatorServiceWorker,
} from './pwa.ts';

export interface WorkerEnv extends CalcSecretEnv {
  LOCK_STATE_DB?: D1DatabaseLike;
  ASSETS?: { fetch(request: Request): Promise<Response> };
}

const STATIC_ICON_PATHS = new Set([
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
]);

export async function handleCalculatorRequest(
  request: Request,
  env: WorkerEnv
): Promise<Response> {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();

  if (url.pathname === '/api/calc') {
    if (method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
        status: 405,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Allow: 'POST',
        },
      });
    }

    let expr = '';
    try {
      const body = (await request.json()) as { expr?: unknown };
      if (typeof body?.expr !== 'string') {
        return new Response(JSON.stringify({ error: 'Bad Request' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }
      expr = body.expr;
    } catch {
      return new Response(JSON.stringify({ error: 'Bad Request' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    const result = await handleCalcEval(expr, env, env.LOCK_STATE_DB);
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  if (method !== 'GET' && method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    return new Response(buildCalculatorHtml(), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
      },
    });
  }

  if (url.pathname === '/manifest.json') {
    return new Response(buildCalculatorManifest(), {
      status: 200,
      headers: {
        'Content-Type': 'application/manifest+json; charset=utf-8',
      },
    });
  }

  if (url.pathname === '/icon.svg') {
    return new Response(buildCalculatorIconSvg(), {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
      },
    });
  }

  if (STATIC_ICON_PATHS.has(url.pathname) && env.ASSETS) {
    return env.ASSETS.fetch(request);
  }

  if (url.pathname === '/sw.js') {
    return new Response(buildCalculatorServiceWorker(), {
      status: 200,
      headers: {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-cache',
      },
    });
  }

  return new Response('Not Found', { status: 404 });
}

const worker = {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleCalculatorRequest(request, env);
  },
};

export default worker;
