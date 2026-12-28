/** Runs a migration from the command line. `--dry-run` reports what would change and writes nothing. */
module.exports = function runFromCli(migrate) {
  // Mongoose would otherwise create missing indexes on connecting, even for a dry run.
  require('mongoose').set('autoIndex', false);
  const { connectDB, disconnectDB } = require('../config/db');
  const log = (m) => console.log(`[migrate] ${m}`);
  connectDB()
    .then(() => migrate({ dryRun: process.argv.includes('--dry-run'), log }))
    .then(disconnectDB)
    .catch(async (err) => {
      console.error('[migrate] Failed:', err.message);
      await disconnectDB();
      process.exit(1);
    });
};
