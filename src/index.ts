import { Command } from "commander";
import { dbCommand } from "./cli/commands/db.js";
import { createBackup } from "./backup/backup.js";
import { verifyBackup } from "./backup/verify.js";
import { restoreBackup } from "./backup/restore.js";
import { listBackups } from "./backup/list.js";
import { showBackupInfo } from "./backup/info.js";
import { deleteBackup } from "./backup/delete.js";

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
            console.error("Backup failed:", error);
            process.exitCode = 1;
        }
    });

program
    .command("verify <fileName>")
    .description("Verify backup integrity")
    .action((fileName: string) => {
        try {
            verifyBackup(fileName);
        } catch (error) {
            console.error("Verification failed:", error);
            process.exitCode = 1;
        }
    });


program
    .command("restore <fileName>")
    .description("Restore a PostgreSQL backup")
    .action(async (fileName: string) => {
        try {
            await restoreBackup(fileName);
        } catch (error) {
            console.error("Restore failed:", error);
            process.exitCode = 1;
        }
    });

program
    .command("list")
    .description("List all available backups")
    .action(() => {
        listBackups();
    });

program
    .command("info <fileName>")
    .description("Display backup information")
    .action((fileName: string) => {
        try {
            showBackupInfo(fileName);
        } catch (error) {
            console.error("Failed to retrieve backup info:", error);
            process.exitCode = 1;
        }
    });

program
    .command("delete <fileName>")
    .description("Delete a backup")
    .action((fileName: string) => {
        try {
            deleteBackup(fileName);
        } catch (error) {
            console.error("Delete failed:", error);
            process.exitCode = 1;
        }
    });
    

program.parse();