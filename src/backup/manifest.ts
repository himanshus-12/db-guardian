import fs from "node:fs";
import path from "node:path";
import { getBackupDirectory } from "../utils/config.js";

export interface BackupManifest {
    fileName: string;
    database: string;
    createdAt: string;
    size: number;
    checksum: string;
}

export function readManifest(
    manifestDirectory: string = getBackupDirectory()
): BackupManifest[] {
    const manifestPath = path.join(manifestDirectory, "manifest.json");

    if (!fs.existsSync(manifestPath)) {
        return [];
    }

    const rawContent = fs.readFileSync(manifestPath, "utf-8");

    let parsed: unknown;
    try {
        parsed = JSON.parse(rawContent);
    } catch {
        throw new Error(`Manifest file is not valid JSON: ${manifestPath}`);
    }

    if (!Array.isArray(parsed)) {
        throw new Error(`Manifest file must contain a JSON array: ${manifestPath}`);
    }

    return parsed as BackupManifest[];
}

export function saveManifest(
    filePath: string,
    checksum: string,
    manifestDirectory: string = getBackupDirectory(),
    databaseName: string = process.env.PGDATABASE || "postgres",
    createdAt: string = new Date().toISOString()
): void {
    if (!fs.existsSync(manifestDirectory)) {
        fs.mkdirSync(manifestDirectory, { recursive: true });
    }

    const manifestPath = path.join(manifestDirectory, "manifest.json");
    const backups = readManifest(manifestDirectory);

    const backupInfo: BackupManifest = {
        fileName: path.basename(filePath),
        database: databaseName,
        createdAt,
        size: fs.statSync(filePath).size,
        checksum,
    };

    backups.push(backupInfo);

    fs.writeFileSync(
        manifestPath,
        JSON.stringify(backups, null, 4)
    );
}

export function removeFromManifest(
    fileName: string,
    manifestDirectory: string = getBackupDirectory()
): boolean {
    const manifestPath = path.join(manifestDirectory, "manifest.json");

    if (!fs.existsSync(manifestPath)) {
        return false;
    }

    const backups = readManifest(manifestDirectory);
    const updated = backups.filter((entry) => entry.fileName !== fileName);

    if (updated.length === backups.length) {
        return false;
    }

    fs.writeFileSync(
        manifestPath,
        JSON.stringify(updated, null, 4)
    );

    return true;
}
