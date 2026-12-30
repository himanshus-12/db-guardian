import "dotenv/config";
import { Pool } from "pg";
import { validateRequiredEnv } from "../utils/config.js";

export function createPool(env: NodeJS.ProcessEnv = process.env): Pool {
    validateRequiredEnv(
        ["PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD"],
        env
    );

    return new Pool({
        host: env.PGHOST!,
        port: Number(env.PGPORT),
        database: env.PGDATABASE!,
        user: env.PGUSER!,
        password: env.PGPASSWORD!,
        max: 10,
    });
}
