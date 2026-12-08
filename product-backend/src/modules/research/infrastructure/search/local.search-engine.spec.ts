import { parseDuckDuckGoHtml, unwrapDuckDuckGoLink } from './duckduckgo.search';
import { LocalSearchEngine } from './local.search-engine';
import { searxngBaseUrl } from './searxng.search';
import { parseWikipediaResponse } from './wikipedia.search';

const DDG_HTML = `
<div class="result"><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fajolote&amp;rut=x">El <b>ajolote</b></a>
<a class="result__snippet" href="#">Anfibio &amp; end&eacute;mico</a></div>
<div class="result result--ad"><a class="result__a" href="https://duckduckgo.com/y.js?ad=1">Anuncio</a>
<a class="result__snippet" href="#">ad</a></div>
<div class="result"><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fes.wikipedia.org%2Fwiki%2FAjolote">Wiki</a>
<a class="result__snippet" href="#">Dup</a></div>`;

const WIKI_BODY = {
  query: {
    pages: [
      {
        title: 'Xochimilco',
        fullurl: 'https://es.wikipedia.org/wiki/Xochimilco',
        extract: 'Alcaldía.',
        index: 2,
      },
      {
        title: 'Ajolote',
        fullurl: 'https://es.wikipedia.org/wiki/Ajolote',
        extract: 'Anfibio.',
        index: 1,
      },
    ],
  },
};

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), { status: 200 });

function fakeFetch(handlers: {
  wiki?: unknown;
  ddg?: string;
  searx?: unknown;
  fail?: RegExp;
}): typeof fetch {
  return (input: string | URL | Request) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    if (handlers.fail?.test(url)) return Promise.reject(new Error('down'));
    if (url.includes('wikipedia.org'))
      return Promise.resolve(json(handlers.wiki ?? { query: { pages: [] } }));
    if (url.includes('duckduckgo.com'))
      return Promise.resolve(new Response(handlers.ddg ?? '', { status: 200 }));
    return Promise.resolve(json(handlers.searx ?? { results: [] }));
  };
}

describe('local search engine', () => {
  it('unwraps result links and skips ads', () => {
    expect(
      unwrapDuckDuckGoLink('//duckduckgo.com/l/?uddg=https%3A%2F%2Fa.com%2Fb'),
    ).toBe('https://a.com/b');
    expect(unwrapDuckDuckGoLink('https://duckduckgo.com/y.js?ad=1')).toBeNull();
    expect(parseDuckDuckGoHtml(DDG_HTML).map(hit => hit.title)).toEqual([
      'El ajolote',
      'Wiki',
    ]);
    expect(parseDuckDuckGoHtml('<form id="challenge-form"></form>')).toEqual(
      [],
    );
  });

  it('keeps Wikipedia rank order with the intro as content', () => {
    const hits = parseWikipediaResponse(WIKI_BODY);
    expect(hits[0]).toMatchObject({
      url: 'https://es.wikipedia.org/wiki/Ajolote',
      content: 'Anfibio.',
    });
  });

  it('interleaves backends and drops duplicate pages', async () => {
    const engine = new LocalSearchEngine(
      fakeFetch({ wiki: WIKI_BODY, ddg: DDG_HTML }),
      null,
    );
    const hits = await engine.search('ajolote', { limit: 10 });
    expect(hits.map(hit => hit.origin)).toEqual([
      'wikipedia',
      'duckduckgo',
      'wikipedia',
    ]);
    expect(hits.filter(hit => hit.url.includes('wiki/Ajolote'))).toHaveLength(
      1,
    );
  });

  it('survives a backend failing and only throws when every backend fails', async () => {
    const partial = new LocalSearchEngine(
      fakeFetch({ wiki: WIKI_BODY, fail: /duckduckgo/ }),
      null,
    );
    await expect(partial.search('ajolote')).resolves.toHaveLength(2);
    const down = new LocalSearchEngine(
      fakeFetch({ fail: /./ }),
      'http://searx.local',
    );
    await expect(down.search('ajolote')).rejects.toThrow('ningún buscador');
  });

  it('reads the SearXNG URL only when it is http(s)', () => {
    expect(searxngBaseUrl('http://127.0.0.1:8888/')).toBe(
      'http://127.0.0.1:8888',
    );
    expect(searxngBaseUrl('ftp://x')).toBeNull();
    expect(searxngBaseUrl('')).toBeNull();
  });
});
