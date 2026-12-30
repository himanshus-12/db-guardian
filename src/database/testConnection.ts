import { createPool } from "./pool.js";

export async function testConnection(): Promise<void> {
    let pool: ReturnType<typeof createPool> | undefined;

    try {
        pool = createPool();
        const result = await pool.query("SELECT NOW()");

        console.log("PostgreSQL connected successfully.");
        console.log("Database time:", result.rows[0].now);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error("Database connection failed:", message);
        process.exitCode = 1;
    } finally {
        if (pool) {
            await pool.end();
        }
    }
}
