const { Pool } = require("pg");
const path = require('path');
require("dotenv").config({ path: path.join(__dirname, '.env') });

const pgPool = new Pool({
  user: process.env.PG_USER || "postgres",
  host: process.env.PG_HOST || "localhost",
  database: process.env.PG_DATABASE || "virtual_court",
  password: process.env.PG_PASSWORD,
  port: process.env.PG_PORT || 5432,
});

async function test() {
  try {
    const client = await pgPool.connect();
    const res = await client.query("SELECT NOW()");
    console.log("Success:", res.rows);
    client.release();
    process.exit(0);
  } catch (err) {
    console.error("Full Error Object:");
    console.error(err);
    process.exit(1);
  }
}

test();
