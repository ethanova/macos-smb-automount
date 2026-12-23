# Sindri SMB auto-mount

| NAS | SMB share |
| --- | --- |
| Synology | `smb://ethangarber@192.168.1.19/Storage` |
| UGREEN | `smb://ethan@192.168.1.12/Storage` |

This LaunchAgent runs when Ethan signs in to Sindri and checks for missing shares every 60 seconds while the Mac is awake. Both NAS devices need to keep their LAN addresses. macOS assigns the mount directory for each `Storage` share, so use the server address to identify each volume.

On first setup, connect to both URLs in Finder with **Command-K** and select **Remember this password in my keychain**. Run the installation commands below from this folder in Ethan’s desktop session.

```sh
install_dir="$HOME/Library/Application Support/SMBAutoMount"
agent="$HOME/Library/LaunchAgents/com.smb.automount.plist"
domain="gui/$(id -u)"

(
    set -e
    /usr/bin/plutil -lint com.smb.automount.plist
    mkdir -p "$install_dir" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
    cp mount.js "$install_dir/"
    cp com.smb.automount.plist "$agent"
    if /bin/launchctl print "$domain/com.smb.automount" >/dev/null 2>&1; then
        /bin/launchctl bootout "$domain/com.smb.automount"
    fi
    /bin/launchctl bootstrap "$domain" "$agent"
)
```

Check the mounted addresses with `/sbin/mount -t smbfs`. To verify a fresh mount, eject a LAN share in Finder and check that it returns within a minute. Mount attempts are logged to `~/Library/Logs/smb-automount.log`.

Sindri’s scheduled SillyTavern backup uses these same LAN addresses to locate both shares in `~/projects/thinkbuntu-cron-jobs/sillytavern-backup/backup-sindri.sh`.
