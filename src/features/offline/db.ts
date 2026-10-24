import * as SQLite from 'expo-sqlite';

let opening: Promise<SQLite.SQLiteDatabase> | null = null;

/** Phone-only key/value store for the offline cache and sync bookkeeping. */
export function offlineDb() {
  opening ??= SQLite.openDatabaseAsync('offline.db').then(async (database) => {
    await database.execAsync(`
      pragma journal_mode = wal;
      create table if not exists kv (key text primary key, value text not null);
    `);
    return database;
  });
  return opening;
}

export async function readValue(key: string): Promise<string | null> {
  const row = await (
    await offlineDb()
  ).getFirstAsync<{ value: string }>('select value from kv where key = ?', [key]);
  return row?.value ?? null;
}

export async function writeValue(key: string, value: string) {
  await (
    await offlineDb()
  ).runAsync('insert or replace into kv (key, value) values (?, ?)', [key, value]);
}

export async function deleteValue(key: string) {
  await (await offlineDb()).runAsync('delete from kv where key = ?', [key]);
}
