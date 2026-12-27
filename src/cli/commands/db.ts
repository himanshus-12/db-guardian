
import { Command } from "commander";
import { testConnection } from "../../database/testConnection.js";

export const dbCommand = new Command("db")
    .description("Database-related operations");

dbCommand
    .command("test")
    .description("Test PostgreSQL database connectivity")
    .action(async () => {
        console.log("Testing PostgreSQL connection...");
        await testConnection();
    });
