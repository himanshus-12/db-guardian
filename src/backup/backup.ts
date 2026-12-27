import "dotenv/config";
import { spawn } from "child_process";
import path from "path";
import fs from "fs";

import { generateChecksum } from "./checksum.js";
import { saveManifest } from "./manifest.js";
import { insertBackup } from "../registry/database.js";

export function createBackup(): Promise<void> {
    return new Promise((resolve, reject) => {

        // 1. Validate required environment variables
        const requiredVariables = [
            "PGHOST",
            "PGPORT",
            "PGUSER",
            "PGDATABASE",
            "PGPASSWORD",
            "PG_BIN_DIR",
        ];

        for (const variable of requiredVariables) {
            if (!process.env[variable]) {
                return reject(
                    new Error(`${variable} is not configured in .env`)
                );
            }
        }

        // 2. Configure PostgreSQL executable path
        const pgDumpPath = path.join(
            process.env.PG_BIN_DIR!,
            "pg_dump.exe"
        );

        if (!fs.existsSync(pgDumpPath)) {
            return reject(
                new Error(`pg_dump.exe not found at: ${pgDumpPath}`)
            );
        }

        // 3. Configure backup directory
        const backupDirectory = path.resolve(
            process.env.BACKUP_DIR || "backups"
        );

        try {
            fs.mkdirSync(backupDirectory, { recursive: true });
        } catch (error) {
            return reject(error);
        }

        // 4. Generate unique backup filename
        const timestamp = new Date()
            .toISOString()
            .replace(/[:.]/g, "-");

        const backupFile = path.join(
            backupDirectory,
            `postgres-${timestamp}.dump`
        );

        // 5. Execute PostgreSQL backup
        const pgDump = spawn(
            pgDumpPath,
            [
                "-h", process.env.PGHOST!,
                "-p", process.env.PGPORT!,
                "-U", process.env.PGUSER!,
                "-d", process.env.PGDATABASE!,
                "-F", "c",
                "-f", backupFile
            ],
            {
                env: {
                    ...process.env,
                    PGPASSWORD: process.env.PGPASSWORD
                }
            }
        );

        let errorOutput = "";

        pgDump.stderr.on("data", (data) => {
            errorOutput += data.toString();
            console.error(data.toString());
        });

        // 6. Handle process errors
        pgDump.on("error", (error) => {
            if (fs.existsSync(backupFile)) {
                fs.unlinkSync(backupFile);
            }
            reject(error);
        });

        // 7. Handle backup completion
        pgDump.on("close", (code) => {

            if (code !== 0) {
                if (fs.existsSync(backupFile)) {
                    fs.unlinkSync(backupFile);
                }

                return reject(
                    new Error(
                        `pg_dump exited with code ${code}. ${errorOutput}`
                    )
                );
            }

            try {
                // 8. Validate generated backup
                if (!fs.existsSync(backupFile)) {
                    throw new Error("Backup file was not created!");
                }

                const stats = fs.statSync(backupFile);

                if (stats.size === 0) {
                    fs.unlinkSync(backupFile);
                    throw new Error("Backup file is empty!");
                }

                // 9. Generate SHA-256 checksum
                const checksum = generateChecksum(backupFile);

                // 10. Store backup metadata in SQLite
                insertBackup({
                    fileName: path.basename(backupFile),
                    databaseName: process.env.PGDATABASE!,
                    createdAt: new Date().toISOString(),
                    size: stats.size,
                    checksum,
                    storagePath: backupFile,
                });

                // 11. Update JSON manifest
                saveManifest(backupFile, checksum);

                console.log("SQLite registry and JSON manifest updated!");
                console.log("Backup created successfully!");
                console.log("Location:", backupFile);
                console.log("Size:", stats.size, "bytes");
                console.log("SHA-256:", checksum);

                resolve();

            } catch (error) {
                if (fs.existsSync(backupFile)) {
                    fs.unlinkSync(backupFile);
                }

                reject(error);
            }
        });
    });
}
