import { ensureAuthMigrated, getAuthDatabaseType } from './auth';

async function main() {
  const dbType = getAuthDatabaseType();
  console.log(`Menjalankan migrasi Better Auth (${dbType})...`);
  await ensureAuthMigrated();
  console.log('Migrasi Better Auth selesai.');
  process.exit(0);
}

main().catch((err) => {
  console.error('Gagal menjalankan migrasi Better Auth:', err);
  process.exit(1);
});
