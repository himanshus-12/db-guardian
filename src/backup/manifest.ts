import fs from "fs";
import path from "path";

interface BackupManifest {
    fileName: string;
    database: string;
    createdAt: string;
    size: number;
    checksum: string;
}

export function saveManifest(
    filePath: string,
    checksum: string,
    manifestDirectory: string = path.resolve("backups")
): void {
    if (!fs.existsSync(manifestDirectory)) {
        fs.mkdirSync(manifestDirectory, { recursive: true });
    }

    const manifestPath = path.join(
        manifestDirectory,
        "manifest.json"
    );

    const backupInfo: BackupManifest = {
        fileName: path.basename(filePath),
        database: process.env.PGDATABASE || "postgres",
        createdAt: new Date().toISOString(),
        size: fs.statSync(filePath).size,
        checksum
    };

    let backups: BackupManifest[] = [];

    if (fs.existsSync(manifestPath)) {
        backups = JSON.parse(
            fs.readFileSync(manifestPath, "utf-8")
        );
    }

    backups.push(backupInfo);

    fs.writeFileSync(
        manifestPath,
        JSON.stringify(backups, null, 4)
    );
}
