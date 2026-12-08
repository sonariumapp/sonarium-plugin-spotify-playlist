import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import plugin from '../index.js';

const fixture = JSON.parse(
  await readFile(new URL('./fixtures/embed-playlist.json', import.meta.url), 'utf8'),
);

const embedPage = (data) =>
  `<!doctype html><html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></body></html>`;

const playlistUrl = 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M';

const fakeApi = (body, status = 200) => {
  const calls = [];
  let provider;
  const api = {
    Http: {
      fetch: async (url) => {
        calls.push(String(url));
        return new Response(body, { status });
      },
    },
    Providers: {
      register: (value) => {
        provider = value;
      },
      unregister: () => true,
    },
    Logger: { info: () => {} },
  };
  return { api, calls, provider: () => provider };
};

const enabledProvider = (body, status) => {
  const fake = fakeApi(body, status);
  plugin.onEnable(fake.api);
  return { ...fake, provider: fake.provider() };
};

test('registers a playlists provider', () => {
  const { provider } = enabledProvider(embedPage(fixture));
  assert.equal(provider.id, 'spotify-playlist');
  assert.equal(provider.kind, 'playlists');
  assert.equal(provider.name, 'Spotify Playlists');
  assert.equal(typeof provider.fetchPlaylistByUrl, 'function');
});

test('matches only open.spotify.com playlist urls', () => {
  const { provider } = enabledProvider(embedPage(fixture));
  const accepted = [
    playlistUrl,
    `${playlistUrl}?si=abc123`,
    'https://open.spotify.com/intl-de/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc',
    `  ${playlistUrl}  `,
  ];
  const rejected = [
    'http://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
    'https://open.spotify.com/track/5tM6eTpydHiDAeyUOcDNHm',
    'https://open.spotify.com/album/37i9dQZF1DXcBWIGoYBM5M',
    'https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M',
    'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
    'https://open.spotify.com/playlist/short',
    'https://example.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
    '',
  ];
  for (const url of accepted) {
    assert.equal(provider.matchesUrl(url), true, url);
  }
  for (const url of rejected) {
    assert.equal(provider.matchesUrl(url), false, url);
  }
});

test('imports the embed playlist as a read-only playlist', async () => {
  const { provider } = enabledProvider(embedPage(fixture));
  const playlist = await provider.fetchPlaylistByUrl(playlistUrl);

  assert.equal(playlist.id, '37i9dQZF1DXcBWIGoYBM5M');
  assert.equal(playlist.name, 'Test Playlist');
  assert.equal(playlist.isReadOnly, true);
  assert.deepEqual(playlist.origin, {
    provider: 'spotify-playlist',
    id: '37i9dQZF1DXcBWIGoYBM5M',
    url: playlistUrl,
  });
  assert.match(playlist.createdAtIso, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(playlist.lastModifiedIso, playlist.createdAtIso);
  assert.equal(playlist.items.length, 3);
});

test('maps titles, artists, durations and spotify ids', async () => {
  const { provider } = enabledProvider(embedPage(fixture));
  const playlist = await provider.fetchPlaylistByUrl(playlistUrl);
  const [first, second] = playlist.items;

  assert.equal(first.id, 'uid-ligature-marks');
  assert.equal(first.track.title, 'Ligature Marks');
  assert.deepEqual(first.track.artists, [
    { name: 'Meshuggah', roles: ['main'] },
  ]);
  assert.equal(first.track.durationMs, 313017);
  assert.deepEqual(first.track.source, {
    provider: 'spotify',
    id: '5tM6eTpydHiDAeyUOcDNHm',
    url: 'https://open.spotify.com/track/5tM6eTpydHiDAeyUOcDNHm',
  });
  assert.equal(first.addedAtIso, playlist.createdAtIso);

  assert.deepEqual(second.track.artists, [
    { name: 'Meshuggah', roles: ['main'] },
    { name: 'Fredrik Thordendal', roles: ['main'] },
  ]);
});

test('skips unplayable, local and non-track entries', async () => {
  const { provider } = enabledProvider(embedPage(fixture));
  const playlist = await provider.fetchPlaylistByUrl(playlistUrl);
  const ids = playlist.items.map((item) => item.track.source.id);

  assert.deepEqual(ids, [
    '5tM6eTpydHiDAeyUOcDNHm',
    '6AkUaYmKQMW7EhzqPqYB5n',
    '5akICC6GXajp4LYiC9FQp9',
  ]);
});

test('carries the playlist cover art from the embed', async () => {
  const { provider } = enabledProvider(embedPage(fixture));
  const playlist = await provider.fetchPlaylistByUrl(playlistUrl);

  assert.equal(playlist.artwork.items.length, 3);
  assert.deepEqual(playlist.artwork.items[0], {
    url: 'https://mosaic.scdn.co/640/test-cover',
    width: 640,
    height: 640,
    purpose: 'cover',
  });
});

test('requests the embed page for the extracted id', async () => {
  const { calls, provider } = enabledProvider(embedPage(fixture));
  await provider.fetchPlaylistByUrl(`${playlistUrl}?si=tracking`);
  assert.deepEqual(calls, [
    'https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M',
  ]);
});

test('rejects a non-playlist url before fetching', async () => {
  const { calls, provider } = enabledProvider(embedPage(fixture));
  await assert.rejects(
    () =>
      provider.fetchPlaylistByUrl(
        'https://open.spotify.com/track/5tM6eTpydHiDAeyUOcDNHm',
      ),
    /Not a Spotify playlist URL/,
  );
  assert.equal(calls.length, 0);
});

test('throws on a failed embed request', async () => {
  const { provider } = enabledProvider('nope', 503);
  await assert.rejects(
    () => provider.fetchPlaylistByUrl(playlistUrl),
    /Spotify embed request failed: HTTP 503/,
  );
});

test('throws when the page has no __NEXT_DATA__', async () => {
  const { provider } = enabledProvider('<html><body>nothing</body></html>');
  await assert.rejects(
    () => provider.fetchPlaylistByUrl(playlistUrl),
    /did not contain __NEXT_DATA__/,
  );
});

test('throws when __NEXT_DATA__ is not valid json', async () => {
  const { provider } = enabledProvider(
    '<script id="__NEXT_DATA__" type="application/json">{nope</script>',
  );
  await assert.rejects(
    () => provider.fetchPlaylistByUrl(playlistUrl),
    /invalid __NEXT_DATA__ JSON/,
  );
});

test('throws when the payload is not a playlist entity', async () => {
  const album = {
    props: { pageProps: { state: { data: { entity: { type: 'album' } } } } },
  };
  const { provider } = enabledProvider(embedPage(album));
  await assert.rejects(
    () => provider.fetchPlaylistByUrl(playlistUrl),
    /did not contain a playlist/,
  );
});
