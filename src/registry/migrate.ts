import fs from "fs";
import path from "path";
import { migrateManifest } from "./database.js";

const manifestPath = path.resolve("backups", "manifest.json");

if (!fs.existsSync(manifestPath)) {
    throw new Error("JSON manifest not found!");
}

const records = JSON.parse(
    fs.readFileSync(manifestPath, "utf-8")
);

migrateManifest(records);
