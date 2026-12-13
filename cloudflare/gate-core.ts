export type GateState = 'live' | 'locked';

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

const NO_STORE = 'no-store, no-cache, must-revalidate';

const NOT_FOUND_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>404 Not Found</title>
  <style>
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      margin: 0;
      padding: 64px 20px;
      text-align: center;
      color: #202124;
      background: #ffffff;
    }
    h1 {
      font-size: 24px;
      font-weight: 500;
      margin: 0 0 8px;
    }
    p {
      font-size: 14px;
      color: #5f6368;
      margin: 0;
    }
  </style>
</head>
<body>
  <h1>404 Not Found</h1>
  <p>The requested URL was not found on this server.</p>
</body>
</html>`;

export async function readGateState(db: D1DatabaseLike | undefined): Promise<GateState> {
  if (!db) {
    return 'locked';
  }

  try {
    const row = await db
      .prepare('SELECT state FROM gate_control WHERE id = 1')
      .first<{ state?: unknown }>();

    if (!row) {
      return 'live';
    }

    if (row.state === 'live') {
      return 'live';
    }

    return 'locked';
  } catch {
    return 'locked';
  }
}

export function buildNotFoundResponse(isHtmlRequest: boolean): Response {
  if (isHtmlRequest) {
    return new Response(NOT_FOUND_HTML, {
      status: 404,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': NO_STORE,
      },
    });
  }

  return new Response('404 Not Found', {
    status: 404,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': NO_STORE,
    },
  });
}

export async function handleGateRequest(
  request: Request,
  db: D1DatabaseLike | undefined,
  forwardLive: (req: Request) => Promise<Response>
): Promise<Response> {
  const url = new URL(request.url);
  const state = await readGateState(db);

  if (url.pathname === '/__gate/status') {
    return new Response(JSON.stringify({ state }), {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': NO_STORE,
      },
    });
  }

  if (state === 'locked') {
    const accept = request.headers.get('accept') || '';
    const isHtmlRequest = accept.toLowerCase().includes('text/html');
    return buildNotFoundResponse(isHtmlRequest);
  }

  const response = await forwardLive(request);
  const contentType = response.headers.get('content-type') || '';

  if (contentType.toLowerCase().includes('text/html')) {
    const headers = new Headers(response.headers);
    headers.set('cache-control', NO_STORE);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  return response;
}
