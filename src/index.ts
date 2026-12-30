import "dotenv/config";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import { dbCommand } from "./cli/commands/db.js";
import { createBackup } from "./backup/backup.js";
import { verifyBackup } from "./backup/verify.js";
import { restoreBackup } from "./backup/restore.js";
import { listBackups } from "./backup/list.js";
import { showBackupInfo } from "./backup/info.js";
import { deleteBackup } from "./backup/delete.js";

function formatError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

async function promptForRestoreConfirmation(details: {
    fileName: string;
    targetDatabase: string;
    host: string;
    port: string;
    isSameAsSource: boolean;
}): Promise<boolean> {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
        throw new Error(
            `Restore requires confirmation. Re-run with --yes to restore "${details.fileName}" into "${details.targetDatabase}".`
        );
    }

    const warning = details.isSameAsSource
        ? " WARNING: Target database matches PGDATABASE!"
        : "";

    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    try {
        const answer = await rl.question(
            `Restore "${details.fileName}" into database "${details.targetDatabase}" on ${details.host}:${details.port}?${warning} (y/N): `
        );
        const normalized = answer.trim().toLowerCase();
        return normalized === "y" || normalized === "yes";
    } finally {
        rl.close();
    }
}

export function createProgram(): Command {
    const program = new Command();

    program
        .name("dbguardian")
        .description("PostgreSQL Backup and Recovery Utility")
        .version("1.0.0");

    program.addCommand(dbCommand);

    program
        .command("backup")
        .description("Create a PostgreSQL database backup")
        .action(async () => {
            try {
                await createBackup();
            } catch (error) {
                console.error("Backup failed:", formatError(error));
                process.exitCode = 1;
            }
        });

    program
        .command("verify <fileName>")
        .description("Verify backup integrity using SHA-256 checksum")
        .action((fileName: string) => {
            try {
                verifyBackup(fileName);
            } catch (error) {
                console.error("Verification failed:", formatError(error));
                process.exitCode = 1;
            }
        });

    program
        .command("restore <fileName>")
        .description("Restore a verified PostgreSQL backup into PGRESTORE_DATABASE")
        .option("-y, --yes", "Skip interactive confirmation prompt")
        .action(async (fileName: string, options: { yes?: boolean }) => {
            try {
                await restoreBackup(fileName, {
                    confirm: options.yes ? undefined : promptForRestoreConfirmation,
                });
            } catch (error) {
                console.error("Restore failed:", formatError(error));
                process.exitCode = 1;
            }
        });

    program
        .command("list")
        .description("List all available backups from the registry")
        .action(() => {
            try {
                listBackups();
            } catch (error) {
                console.error("Failed to list backups:", formatError(error));
                process.exitCode = 1;
            }
        });

    program
        .command("info <fileName>")
        .description("Display detailed metadata for a backup")
        .action((fileName: string) => {
            try {
                showBackupInfo(fileName);
            } catch (error) {
                console.error("Failed to retrieve backup info:", formatError(error));
                process.exitCode = 1;
            }
        });

    program
        .command("delete <fileName>")
        .description("Delete a backup file and remove its registry and manifest entries")
        .action((fileName: string) => {
            try {
                deleteBackup(fileName);
            } catch (error) {
                console.error("Delete failed:", formatError(error));
                process.exitCode = 1;
            }
        });

    return program;
}

const isMainModule =
    Boolean(process.argv[1]) &&
    path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
    const program = createProgram();
    await program.parseAsync();
}
