
import "dotenv/config";
import { spawn } from "child_process";
import path from "path";
import { db } from "../registry/database.js";
import { generateChecksum } from "./checksum.js";
import fs from "fs";

export function restoreBackup(fileName: string): Promise<void> {
    return new Promise((resolve, reject) => {

        // 1. Validate configuration
        const requiredVariables = [
            "PGHOST",
            "PGPORT",
            "PGUSER",
            "PGPASSWORD",
            "PG_BIN_DIR",
            "PGRESTORE_DATABASE",
        ];

        for (const variable of requiredVariables) {
            if (!process.env[variable]) {
                return reject(
                    new Error(`${variable} is not configured in .env`)
                );
            }
        }

        // 2. Locate pg_restore executable
        const pgRestorePath = path.join(
            process.env.PG_BIN_DIR!,
            "pg_restore.exe"
        );

        if (!fs.existsSync(pgRestorePath)) {
            return reject(
                new Error(`pg_restore.exe not found at: ${pgRestorePath}`)
            );
        }

        // 3. Find backup in SQLite registry
        const backup = db.prepare(`
            SELECT checksum, storage_path
            FROM backups
            WHERE file_name = ?
        `).get(fileName) as
            | { checksum: string; storage_path: string }
            | undefined;

        if (!backup) {
            return reject(
                new Error("Backup not found in SQLite registry!")
            );
        }

        // 4. Check whether backup file exists
        if (!fs.existsSync(backup.storage_path)) {
            return reject(new Error("Backup file not found!"));
        }

        // 5. Verify backup integrity
        const currentChecksum = generateChecksum(backup.storage_path);

        if (currentChecksum !== backup.checksum) {
            return reject(
                new Error("Backup integrity check failed! Restore aborted.")
            );
        }

        console.log("Backup integrity verified. Starting restore...");

        // 6. Restore into configured target database
        const pgRestore = spawn(
            pgRestorePath,
            [
                "-h", process.env.PGHOST!,
                "-p", process.env.PGPORT!,
                "-U", process.env.PGUSER!,
                "-d", process.env.PGRESTORE_DATABASE!,
                "--no-owner",
                backup.storage_path
            ],
            {
                env: {
                    ...process.env,
                    PGPASSWORD: process.env.PGPASSWORD
                }
            }
        );

        let errorOutput = "";

        pgRestore.stderr.on("data", (data) => {
            errorOutput += data.toString();
            console.error(data.toString());
        });

        pgRestore.on("error", reject);

        pgRestore.on("close", (code) => {
            if (code === 0) {
                console.log("Database restored successfully!");
                console.log(
                    "Target database:",
                    process.env.PGRESTORE_DATABASE
                );
                resolve();
            } else {
                reject(
                    new Error(
                        `pg_restore exited with code ${code}. ${errorOutput}`
                    )
                );
            }
        });
    });
}
