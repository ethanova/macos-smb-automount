ObjC.import("Foundation");
ObjC.import("NetFS");

function run(urls) {
    if (urls.length === 0) {
        throw new Error("Pass at least one smb://server/share URL.");
    }

    // Validate the entire configuration before attempting any mounts.
    const shares = urls.map((address, index) => {
        const url = $.NSURLComponents.componentsWithString(address);
        const share = smbShare(url);
        if (share === null || !url.password.isNil() || !url.port.isNil() ||
            !url.query.isNil() || !url.fragment.isNil()) {
            throw new Error(`Invalid SMB URL in argument ${index + 1}. Use smb://[user@]server/share.`);
        }
        share.url = url.URL;
        return share;
    });

    const mounted = mountedShares();
    const reachable = new Map();
    for (const share of shares) {
        if (mounted.has(share.key)) {
            continue;
        }
        if (!reachable.has(share.host)) {
            const probe = command("/usr/bin/nc", ["-z", "-G", "3", "--", share.host, "445"], false);
            reachable.set(share.host, probe.status === 0);
        }
        if (!reachable.get(share.host)) {
            continue;
        }

        const mountpoints = Ref();
        const openOptions = $.NSMutableDictionary.alloc.init;
        openOptions.setObjectForKey($($.kNAUIOptionNoUI), $($.kNAUIOptionKey));
        const status = $.NetFSMountURLSync(share.url, null, null, null, openOptions, null, mountpoints);
        if (status === 0) {
            mounted.add(share.key);
            log(`Mounted ${share.host}/${share.name}`);
        } else {
            log(`Could not mount ${share.host}/${share.name} (NetFS status ${status}).`);
        }
    }
}

function smbShare(url) {
    if (url.isNil() || ObjC.unwrap(url.scheme) !== "smb") {
        return null;
    }
    const host = ObjC.unwrap(url.host);
    const path = ObjC.unwrap(url.path);
    if (!host || !path || !/^\/[^/]+\/?$/.test(path)) {
        return null;
    }
    const name = path.slice(1).replace(/\/$/, "");
    const server = host.toLowerCase();
    return { host: server.replace(/^\[(.*)\]$/, "$1"), name, key: `${server}/${name.toLowerCase()}` };
}

function mountedShares() {
    const result = command("/sbin/mount", ["-t", "smbfs"], true);
    if (result.status !== 0) {
        throw new Error("Could not read the SMB mount table.");
    }

    const mounted = new Set();
    for (const line of result.output.split("\n")) {
        // macOS reports SMB mounts as //user@server/share on /Volumes/...
        const end = line.indexOf(" on /");
        if (!line.startsWith("//") || end < 0) {
            continue;
        }
        const share = smbShare($.NSURLComponents.componentsWithString("smb:" + line.slice(0, end)));
        if (share !== null) {
            mounted.add(share.key);
        }
    }
    return mounted;
}

function command(path, args, captureOutput) {
    const task = $.NSTask.alloc.init;
    const pipe = captureOutput ? $.NSPipe.pipe : null;
    task.launchPath = path;
    task.arguments = args;
    task.standardOutput = captureOutput ? pipe : $.NSFileHandle.fileHandleWithNullDevice;
    task.standardError = captureOutput ? $.NSFileHandle.fileHandleWithStandardError : $.NSFileHandle.fileHandleWithNullDevice;
    task.launch;
    const data = captureOutput ? pipe.fileHandleForReading.readDataToEndOfFile : null;
    task.waitUntilExit;
    return {
        status: task.terminationStatus,
        output: captureOutput ? ObjC.unwrap($.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding)) : ""
    };
}

function log(message) {
    const line = $(`[${new Date().toISOString()}] ${message}\n`);
    $.NSFileHandle.fileHandleWithStandardError.writeData(line.dataUsingEncoding($.NSUTF8StringEncoding));
}
