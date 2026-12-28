const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { createApp } = require('./app');
const { User } = require('./models');
const { needsMigration, migrateCaseRefs } = require('./migrations/caseRefFormat');
const { needsOfficerIds, fillOfficerIds } = require('./migrations/officerIds');

async function main() {
  await connectDB();

  // Embedded demo mode seeds itself on first run so it works out of the box.
  if (env.USE_EMBEDDED_DB && (await User.countDocuments({})) === 0) {
    console.log('[seed] Empty embedded database - loading demonstration data...');
    await require('./seed/seed').seed({ log: true });
  }

  // The embedded demo database is private to this project, so it is converted automatically.
  // For any other database the administrator runs the migration.
  if (await needsMigration()) {
    if (env.USE_EMBEDDED_DB) await migrateCaseRefs({ log: (m) => console.log(`[migrate] ${m}`) });
    else console.warn('[warn] This database still uses the old case reference format. Run: npm run migrate:case-refs');
  }
  if (await needsOfficerIds()) {
    if (env.USE_EMBEDDED_DB) await fillOfficerIds({ log: (m) => console.log(`[migrate] ${m}`) });
    else console.warn('[warn] Officer accounts have no Belt and PIS Numbers yet. Run: npm run migrate:officer-ids');
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[api] PCIMS API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[fatal]', err.message);
  if (/ECONNREFUSED|Server selection/i.test(err.message)) {
    console.error(
      'Could not reach MongoDB. Start MongoDB locally, set MONGODB_URI in backend/.env, ' +
        'or run "npm run dev:embedded" to use the embedded demo database.'
    );
  }
  process.exit(1);
});
