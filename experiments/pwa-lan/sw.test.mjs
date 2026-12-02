import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

test('offline navigation falls back to the cached shell', async () => {
  const handlers = {};
  const shell = { source: 'cache' };
  let online = false;
  runInNewContext(readFileSync(new URL('./sw.js', import.meta.url), 'utf8'), {
    URL,
    self: { location: { origin: 'https://extendly.test' }, addEventListener: (name, handler) => { handlers[name] = handler; } },
    caches: { match: async key => key === '/' ? shell : undefined },
    fetch: async () => { if (!online) throw new Error('offline'); return { source: 'network' }; },
  });

  const request = { method: 'GET', mode: 'navigate', url: 'https://extendly.test/index.html?v=3' };
  let result;
  handlers.fetch({ request, respondWith: promise => { result = promise; } });
  assert.equal(await result, shell);

  online = true;
  handlers.fetch({ request, respondWith: promise => { result = promise; } });
  assert.equal((await result).source, 'network');
});
