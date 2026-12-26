# Connect profile activity

## WakaTime

Copy the personal OAuth token from [WakaTime OAuth](https://wakatime.com/oauth). Use the OAuth token described in [WakaTime’s API docs](https://wakatime.com/developers), separate from the editor plugin key.

Run this command and paste the token at the hidden prompt.

```sh
gh secret set WAKATIME_TOKEN --repo n4bi10p/n4bi10p
```

The profile displays today’s total, the total across seven calendar days, and today’s WakaTime activity blocks in Asia/Kolkata. A block comes from WakaTime's Durations API and can break when the tracked project changes.

## Spotify

The README reads the public metadata endpoint at `https://n4bi10p.dev/activity/spotify.json`. The portfolio Worker manages the Spotify connection and listening-history permission. Current playback displays “Playing at last check”. Paused or idle playback displays “Last played”, with the song's playback timestamp in IST.

The README embeds cover art in the SVG and links to the song. It refreshes every 15 minutes through this repository's workflow. GitHub scheduling and image caching can delay updates.

## Refresh

Once the workflow is on `main` and the secrets are present, run **Refresh profile activity** from the Actions tab for the first fetch. It is scheduled every 15 minutes and commits only when the rendered card or song links change. GitHub’s scheduler and image caches can delay what visitors see. The Spotify link under the card opens the active track. Paused, local, and idle playback show the latest song from listening history. Previously published totals, tracks, and embedded cover art remain in the public Git history.
