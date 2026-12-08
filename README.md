# spotify playlists

a read-only playlist import plugin for sonarium. paste a public spotify playlist
link and get its track list as a local playlist.

- reads the public embed page at `open.spotify.com/embed/playlist/<id>`. no
  oauth, no account, no api key
- keeps titles, artists, durations and the playlist cover
- skips tracks spotify marks unplayable, plus local files and podcast episodes
- tracks are metadata only: sonarium matches them against your streaming
  providers when you play the playlist
- contacts only `open.spotify.com`, through `api.Http.fetch`

## install

install **spotify playlists** from the sonarium plugin store. the playlists
provider shows up in the playlist import flow; paste a link there.

## supported links

```text
https://open.spotify.com/playlist/<id>
https://open.spotify.com/intl-<locale>/playlist/<id>
```

query strings such as `?si=...` are fine. `spotify:playlist:` uris and links to
albums, tracks or artist pages are rejected.

## development

```sh
node --test
node scripts/live-import.mjs [playlist-url]
```

plain esm, no build step. the entry point is `index.js`. the live script is not
part of the test suite; it imports a real playlist through a fake `api.Http`
that calls global `fetch`.

## notes

the embed payload is undocumented and can change without notice. if spotify
changes its shape, the plugin fails with a clear error instead of importing a
partial playlist.

## privacy

the plugin sends only the playlist id to spotify, as part of the embed url. it
does not send a user id, device id, library contents or listening history.

## trademarks

spotify is a trademark of spotify ab. this plugin is not affiliated with or
endorsed by spotify.

## license

AGPL-3.0-only.
