// config

const PROVIDER_ID = 'spotify-playlist';
const PROVIDER_NAME = 'Spotify Playlists';
const EMBED_BASE = 'https://open.spotify.com/embed/playlist';
const TRACK_URL_BASE = 'https://open.spotify.com/track';

// open.spotify.com links copied from the web app may carry a locale prefix
// and tracking query (?si=...). only a real playlist path with a 22-char
// base62 id is accepted; spotify: URIs and other entity types are not.
const PLAYLIST_URL =
  /^https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[A-Z]{2})?\/)?playlist\/([A-Za-z0-9]{22})(?:[?#][^\s]*)?$/;

const NEXT_DATA =
  /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/;
const SPOTIFY_TRACK_URI = /^spotify:track:([A-Za-z0-9]{22})$/;

// mappers

const text = (value) => (typeof value === 'string' ? value.trim() : '');

const playlistIdFromUrl = (url) => {
  const match = typeof url === 'string' ? url.trim().match(PLAYLIST_URL) : null;
  if (!match) {
    throw new Error(`Not a Spotify playlist URL: ${url}`);
  }
  return match[1];
};

const matchesUrl = (url) =>
  typeof url === 'string' && PLAYLIST_URL.test(url.trim());

const artistsFromSubtitle = (subtitle) => {
  const names = text(subtitle)
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  if (names.length === 0) {
    return [{ name: 'Unknown artist', roles: ['main'] }];
  }
  return names.map((name) => ({ name, roles: ['main'] }));
};

const artworkFromSources = (sources) => {
  const items = (Array.isArray(sources) ? sources : [])
    .filter((source) => source && text(source.url))
    .map((source) => ({
      url: text(source.url),
      width: Number.isFinite(source.width) ? source.width : undefined,
      height: Number.isFinite(source.height) ? source.height : undefined,
      purpose: 'cover',
    }));
  return items.length > 0 ? { items } : undefined;
};

const playlistArtwork = (entity) =>
  artworkFromSources(entity?.coverArt?.sources) ??
  artworkFromSources(entity?.visualIdentity?.image);

const mapTrackItem = (entry, addedAtIso) => {
  if (!entry || entry.isPlayable === false) {
    return null;
  }
  const match = text(entry.uri).match(SPOTIFY_TRACK_URI);
  if (!match) {
    return null;
  }
  const title = text(entry.title);
  if (!title) {
    return null;
  }
  const id = match[1];
  const duration = Number(entry.duration);
  return {
    id: text(entry.uid) || `spotify-track-${id}`,
    addedAtIso,
    track: {
      title,
      artists: artistsFromSubtitle(entry.subtitle),
      durationMs:
        Number.isFinite(duration) && duration > 0 ? duration : undefined,
      source: {
        provider: 'spotify',
        id,
        url: `${TRACK_URL_BASE}/${id}`,
      },
    },
  };
};

const mapPlaylist = (entity, id, url, now) => {
  const items = (Array.isArray(entity.trackList) ? entity.trackList : [])
    .map((entry) => mapTrackItem(entry, now))
    .filter(Boolean);
  return {
    id,
    name: text(entity.name) || text(entity.title) || 'Spotify playlist',
    createdAtIso: now,
    lastModifiedIso: now,
    origin: { provider: PROVIDER_ID, id, url },
    isReadOnly: true,
    artwork: playlistArtwork(entity),
    items,
  };
};

const readNextData = (html) => {
  const match = html.match(NEXT_DATA);
  if (!match) {
    throw new Error('Spotify embed page did not contain __NEXT_DATA__');
  }
  try {
    return JSON.parse(match[1]);
  } catch {
    throw new Error('Spotify embed page contained invalid __NEXT_DATA__ JSON');
  }
};

// provider

const createProvider = (api) => ({
  id: PROVIDER_ID,
  kind: 'playlists',
  name: PROVIDER_NAME,
  matchesUrl,

  fetchPlaylistByUrl: async (url) => {
    const id = playlistIdFromUrl(url);
    const response = await api.Http.fetch(`${EMBED_BASE}/${id}`);
    if (!response.ok) {
      throw new Error(`Spotify embed request failed: HTTP ${response.status}`);
    }
    const data = readNextData(await response.text());
    const entity = data?.props?.pageProps?.state?.data?.entity;
    if (!entity || entity.type !== 'playlist') {
      throw new Error('Spotify embed payload did not contain a playlist');
    }
    return mapPlaylist(entity, id, url, new Date().toISOString());
  },
});

const plugin = {
  onEnable(api) {
    api.Providers.register(createProvider(api));
    api.Logger.info(`${PROVIDER_NAME} enabled`);
  },
  onDisable(api) {
    api.Providers.unregister(PROVIDER_ID);
    api.Logger.info(`${PROVIDER_NAME} disabled`);
  },
};

export { createProvider, matchesUrl, playlistIdFromUrl };
export default plugin;
