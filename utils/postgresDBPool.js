// postgresDBPool.js
require("dotenv").config(); // Load environment variables
const { Pool } = require("pg");

// Create a connection pool using the DATABASE_URL from your .env
const dbConnection = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false, // Required for Render’s managed PostgreSQL
  },
});

// Test the connection
dbConnection
  .connect()
  .then(() => console.log("✅ Connected to Render PostgreSQL database."))
  .catch((err) => console.error("❌ Error connecting to the database:", err));

module.exports = dbConnection;