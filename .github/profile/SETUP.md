# Connect profile activity

## WakaTime

Copy the personal OAuth token from [WakaTime OAuth](https://wakatime.com/oauth). Use the OAuth token described in [WakaTime’s API docs](https://wakatime.com/developers), separate from the editor plugin key.

Run this command and paste the token at the hidden prompt.

```sh
gh secret set WAKATIME_TOKEN --repo n4bi10p/n4bi10p
```

The profile displays today’s total, the total across seven calendar days, and today’s WakaTime activity blocks in Asia/Kolkata. A block comes from WakaTime's Durations API and can break when the tracked project changes.

## Spotify

In the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), use a Web API app with the exact redirect URI `http://127.0.0.1:8765/callback`. A Development Mode app requires Premium for its owner. If you authorize a different account, add that account in the app’s user settings first. [Development Mode requirements](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide)

To grant `user-read-currently-playing` and save the three Actions secrets, run this from the repo with `gh` signed in.

```sh
python3 .github/profile/authorize-spotify.py
```

After Spotify redirects, the browser may show a connection error. Copy the full loopback URL from its address bar into the script’s hidden prompt. The script exchanges the code and sends the secrets to GitHub without printing them. Re-run it to reauthorize when the refresh token expires. [Spotify authorization flow](https://developer.spotify.com/documentation/web-api/tutorials/code-flow) · [Refresh token lifetime](https://developer.spotify.com/documentation/web-api/tutorials/refreshing-tokens)

## Refresh

Once the workflow is on `main` and the secrets are present, run **Refresh profile activity** from the Actions tab for the first fetch. It is scheduled every 15 minutes and commits only when the rendered panel or song link changes. GitHub’s scheduler and image caches can delay what visitors see. The song panel shows when Spotify reported active playback and links to the track. Paused, local, and idle playback leave the song title out. Previously published totals and tracks remain in the public Git history.
