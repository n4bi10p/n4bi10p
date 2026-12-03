"""Authorize the profile's Spotify read scope and store its GitHub Actions secrets."""

import base64
import getpass
import json
import secrets
import subprocess
import urllib.error
import urllib.parse
import urllib.request

REPO = "n4bi10p/n4bi10p"
CALLBACK = "http://127.0.0.1:8765/callback"


def main():
    client_id = input("Spotify client ID: ").strip()
    client_secret = getpass.getpass("Spotify client secret: ").strip()
    if not client_id or not client_secret:
        raise SystemExit("Both Spotify app values are required.")

    state = secrets.token_urlsafe(32)
    params = urllib.parse.urlencode({
        "client_id": client_id,
        "response_type": "code",
        "redirect_uri": CALLBACK,
        "scope": "user-read-currently-playing",
        "state": state,
    })
    print("Open this URL and approve access for your Spotify account.")
    print("https://accounts.spotify.com/authorize?" + params)
    callback = urllib.parse.urlsplit(getpass.getpass("Paste the full redirect URL: ").strip())
    values = urllib.parse.parse_qs(callback.query)
    if callback._replace(query="", fragment="").geturl() != CALLBACK:
        raise SystemExit("The redirect URL does not match the registered callback.")
    if values.get("state") != [state] or len(values.get("code", [])) != 1:
        raise SystemExit("Authorization was declined or the callback did not match this session.")

    auth = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode()
    request = urllib.request.Request(
        "https://accounts.spotify.com/api/token",
        data=urllib.parse.urlencode({
            "grant_type": "authorization_code",
            "code": values["code"][0],
            "redirect_uri": CALLBACK,
        }).encode(),
        headers={
            "Authorization": f"Basic {auth}",
            "Content-Type": "application/x-www-form-urlencoded",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            token = json.load(response).get("refresh_token")
    except urllib.error.URLError:
        raise SystemExit("Spotify could not exchange the code. Check the app credentials and retry.") from None
    if not isinstance(token, str) or not token:
        raise SystemExit("Spotify did not return a refresh token.")

    for name, value in (
        ("SPOTIFY_CLIENT_ID", client_id),
        ("SPOTIFY_CLIENT_SECRET", client_secret),
        ("SPOTIFY_REFRESH_TOKEN", token),
    ):
        subprocess.run(["gh", "secret", "set", name, "--repo", REPO], input=value, text=True, check=True)
    print("Spotify Actions secrets saved.")


if __name__ == "__main__":
    main()
