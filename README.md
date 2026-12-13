# macOS SMB Auto-Mount

A per-user LaunchAgent mounts your SMB shares in Finder at login and retries missing shares every 60 seconds while you’re logged in and the Mac is awake. It checks TCP port 445 before trying a server. Existing volumes are left mounted so macOS can reconnect after sleep or a network change.

## 1. Pick the two SMB URLs

Use the same addresses at home and away. If the SMB server runs Tailscale, use its full MagicDNS name or Tailscale IP. Both shares can use the same host. If the server can’t run Tailscale, use its LAN address through an approved Tailscale subnet router and test it on an outside network. Overlapping LAN address ranges can affect routing.

Example URLs for two shares on one server:

```text
smb://nas.example.ts.net/Documents
smb://nas.example.ts.net/Media%20Archive
```

Use `%20` for spaces and URL-encode other reserved characters in names. If you need to select a specific account, use `smb://username@host/share`. Keep passwords in Keychain. The agent uses the standard SMB port (445) and accepts a share name as the only path component.

See [Tailscale MagicDNS](https://tailscale.com/docs/features/magicdns) and [Tailscale subnet routers](https://tailscale.com/docs/features/subnet-routers).

## 2. Save and verify the credentials

Connect Tailscale on the Mac. In Finder, press **Command-K** and connect to each exact URL. Sign in as a registered user and select **Remember this password in my keychain**. Open a file or browse each share to confirm you have access.

Eject both volumes in Finder, then run this from the repo with your two URLs:

```sh
/usr/bin/osascript ./mount.js \
  'smb://ugreen.turkey-featherback.ts.net/Storage' \
  'smb://synology.turkey-featherback.ts.net/Storage'

/sbin/mount -t smbfs
```

Both volumes should reappear in Finder. The script uses macOS NetFS with authentication dialogs disabled. If it logs a NetFS error, reconnect in Finder with the exact host and account first, then repeat the test.

## 3. Install the LaunchAgent

If you installed an earlier version, first unload it with
`launchctl bootout "gui/$(id -u)/com.smb.automount"`. If your `~/.wakeup`
runs `launchctl stop com.smb.automount`, remove that line. The new agent
handles retries on its own.

Run these commands from the repo:

```sh
install_dir="$HOME/Library/Application Support/SMBAutoMount"
agent="$HOME/Library/LaunchAgents/com.smb.automount.plist"

mkdir -p "$install_dir" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
cp mount.js "$install_dir/"
cp com.smb.automount.plist "$agent"
nano "$agent"
```

In the plist, replace both occurrences of `YOUR_USERNAME` with your macOS short username (`id -un`). If your home directory is outside `/Users`, use its full path in both entries. Replace the two sample URLs with the exact URLs from step 2. In Nano, press **Control-O**, **Return**, then **Control-X**.

Validate and load the agent from your logged-in desktop session:

```sh
plutil -lint "$agent" &&
  launchctl bootstrap "gui/$(id -u)" "$agent"
```

## 4. Test login, wake, and remote access

1. Eject both volumes in Finder and check that they remount. To start an immediate check, run `launchctl kickstart "gui/$(id -u)/com.smb.automount"`.
2. Sleep and wake the Mac, then open a file from each share. If macOS dropped a volume, allow about a minute for an automatic retry.
3. Switch to a phone hotspot with Tailscale connected. Verify you can open files on both shares. Eject them once and let the agent remount them to test a fresh connection away from home.

## Troubleshooting and removal

- Check the agent with `launchctl print "gui/$(id -u)/com.smb.automount"`. An idle agent is normal between checks.
- Check mounts with `/sbin/mount -t smbfs` and see mount attempts with `tail -f ~/Library/Logs/smb-automount.log`. When a host fails the TCP probe, the agent skips it quietly until the next run. Test the probe directly with `nc -vz -G 3 nas.example.ts.net 445`, using your actual host.
- If a mounted volume stays listed but won’t open after the server is reachable again, close any files using it and eject it in Finder. The next check can mount it again. Use the same host spelling for manual connections and for the agent so it recognizes existing mounts.
- To change the URLs, stop the job with `launchctl bootout "gui/$(id -u)/com.smb.automount"`, edit the installed plist, and run the validation and bootstrap commands again.
- To uninstall, boot out the job as above and delete `~/Library/LaunchAgents/com.smb.automount.plist` and `~/Library/Application Support/SMBAutoMount/mount.js`. You can eject the shares in Finder.

## License

MIT
