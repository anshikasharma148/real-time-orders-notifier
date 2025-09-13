/**
 * db.js
 * MongoDB connection helper
 */

const { MongoClient } = require('mongodb');
const dotenv = require('dotenv');
dotenv.config();

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI not set in environment (see .env.example)");
  process.exit(1);
}

const client = new MongoClient(uri, {
  // recommended options are fine; driver v5 handles most defaults
  // useUnifiedTopology is default now
});

async function connect() {
  if (!client.topology || !client.topology.isConnected()) {
    await client.connect();
  }
  return client;
}

function db() {
  const dbName = process.env.DB_NAME || 'orders_db';
  return client.db(dbName);
}

async function close() {
  if (client) await client.close();
}

module.exports = { client, connect, db, close };
