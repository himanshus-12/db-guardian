import { db } from "./database.js";

const backups = db.prepare(
    "SELECT * FROM backups"
).all();

console.log(backups);

db.close();
