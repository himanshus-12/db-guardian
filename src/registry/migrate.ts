import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { readManifest } from "../backup/manifest.js";
import { getBackupDirectory } from "../utils/config.js";
import { db, migrateManifest } from "./database.js";

const backupDirectory = getBackupDirectory();
const manifestPath = path.join(backupDirectory, "manifest.json");

try {
    if (!fs.existsSync(manifestPath)) {
        throw new Error(`JSON manifest not found at: ${manifestPath}`);
    }

    const records = readManifest(backupDirectory);
    const result = migrateManifest(records, db, backupDirectory);

    console.log("Manifest migration complete.");
    console.log("Migrated:", result.migrated);
    console.log("Skipped:", result.skipped);
} catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Migration failed:", message);
    process.exitCode = 1;
} finally {
    db.close();
}
