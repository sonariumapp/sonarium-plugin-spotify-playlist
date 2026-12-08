import plugin from '../index.js';

const DEFAULT_URL = 'https://open.spotify.com/playlist/77WLHEjkKYJwo3lnUnFOhX';
const url = process.argv[2] ?? DEFAULT_URL;

let provider;
const api = {
  Http: {
    // the provider only knows api.Http.fetch; wire it to the real fetch here
    fetch: (target) =>
      fetch(target, {
        headers: {
          'user-agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
          'accept-language': 'en',
        },
      }),
  },
  Providers: {
    register: (value) => {
      provider = value;
    },
    unregister: () => true,
  },
  Logger: { info: () => {} },
};

plugin.onEnable(api);

const playlist = await provider.fetchPlaylistByUrl(url);
const sample = playlist.items.slice(0, 3).map((item) => ({
  title: item.track.title,
  artists: item.track.artists.map((artist) => artist.name),
  durationMs: item.track.durationMs,
  source: item.track.source,
}));

console.log(
  JSON.stringify(
    {
      id: playlist.id,
      name: playlist.name,
      isReadOnly: playlist.isReadOnly,
      artwork: playlist.artwork?.items?.[0] ?? null,
      itemCount: playlist.items.length,
      firstThree: sample,
    },
    null,
    2,
  ),
);
