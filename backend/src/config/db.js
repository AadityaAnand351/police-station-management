const dns = require('node:dns');

// Workaround for the default Windows DNS resolver issue
dns.setServers(['8.8.8.8', '8.8.4.4']);

const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const env = require('./env');

let embedded = null;

/**
 * Connects to MongoDB.
 * - Normal mode: uses MONGODB_URI (local MongoDB Community Server or MongoDB Atlas).
 * - Embedded mode (USE_EMBEDDED_DB=true): starts a local mongod via mongodb-memory-server,
 *   persisted to backend/.mongo-data, so the demo can run without installing MongoDB.
 */
async function connectDB(uriOverride) {
  let uri = uriOverride || env.MONGODB_URI;

  if (!uriOverride && env.USE_EMBEDDED_DB) {
    // Keep the downloaded mongod binary inside the project regardless of the working directory.
    process.env.MONGOMS_DOWNLOAD_DIR ||= path.resolve(__dirname, '..', '..', 'node_modules', '.cache', 'mongodb-memory-server');
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const dbPath = path.resolve(__dirname, '..', '..', '.mongo-data');
    fs.mkdirSync(dbPath, { recursive: true });
    embedded = await MongoMemoryServer.create({
      instance: { dbPath, storageEngine: 'wiredTiger', port: 27019 },
    });
    uri = embedded.getUri('pcims_demo');
    console.log(`[db] Embedded MongoDB started (data in ${dbPath})`);
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  console.log(`[db] Connected to ${mongoose.connection.name}`);
  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (embedded) {
    await embedded.stop({ doCleanup: false });
    embedded = null;
  }
}

module.exports = { connectDB, disconnectDB };
