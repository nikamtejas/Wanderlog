import * as SQLite from 'expo-sqlite';

import type { TrackingSession, TrackPoint } from './types';

/**
 * Points live in SQLite on the phone until they are uploaded, so tracking keeps
 * working offline and survives the app being killed. Synced points are kept a
 * while for stop suggestions, then pruned.
 */
let opening: Promise<SQLite.SQLiteDatabase> | null = null;

function db() {
  opening ??= SQLite.openDatabaseAsync('tracking.db').then(async (database) => {
    await database.execAsync(`
      pragma journal_mode = wal;
      create table if not exists points (
        id integer primary key autoincrement,
        trip_id text not null,
        recorded_at integer not null,
        lat real not null,
        lng real not null,
        accuracy real,
        altitude real,
        synced integer not null default 0
      );
      create unique index if not exists points_trip_recorded_at on points (trip_id, recorded_at);
      create index if not exists points_synced on points (synced, id);
      create table if not exists kv (key text primary key, value text not null);
    `);
    return database;
  });
  return opening;
}

type PointRow = {
  id: number;
  trip_id: string;
  recorded_at: number;
  lat: number;
  lng: number;
  accuracy: number | null;
  altitude: number | null;
};

const toPoint = (row: PointRow): TrackPoint => ({
  lat: row.lat,
  lng: row.lng,
  recordedAt: row.recorded_at,
  accuracy: row.accuracy,
  altitude: row.altitude,
});

export type QueuedPoint = TrackPoint & { id: number; tripId: string };

export async function addPoints(tripId: string, points: readonly TrackPoint[]) {
  const database = await db();
  await database.withTransactionAsync(async () => {
    for (const p of points) {
      // The OS can redeliver a fix; the unique index keeps one copy.
      await database.runAsync(
        'insert or ignore into points (trip_id, recorded_at, lat, lng, accuracy, altitude) values (?, ?, ?, ?, ?, ?)',
        [tripId, p.recordedAt, p.lat, p.lng, p.accuracy, p.altitude],
      );
    }
  });
}

/** The oldest queued points, all from one trip so a rejected batch never takes another trip's. */
export async function unsyncedPoints(limit: number): Promise<QueuedPoint[]> {
  const rows = await (
    await db()
  ).getAllAsync<PointRow>(
    `select * from points
     where synced = 0
       and trip_id = (select trip_id from points where synced = 0 order by id limit 1)
     order by id limit ?`,
    [limit],
  );
  return rows.map((row) => ({ ...toPoint(row), id: row.id, tripId: row.trip_id }));
}

export async function countUnsynced(): Promise<number> {
  const row = await (
    await db()
  ).getFirstAsync<{ n: number }>('select count(*) as n from points where synced = 0');
  return row?.n ?? 0;
}

const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');

export async function markSynced(ids: readonly number[]) {
  if (ids.length === 0) return;
  await (
    await db()
  ).runAsync(`update points set synced = 1 where id in (${placeholders(ids.length)})`, [...ids]);
}

/** For points the server will never accept (trip deleted, no longer mine). */
export async function deletePoints(ids: readonly number[]) {
  if (ids.length === 0) return;
  await (
    await db()
  ).runAsync(`delete from points where id in (${placeholders(ids.length)})`, [...ids]);
}

export async function pruneSynced(before: number) {
  await (await db()).runAsync('delete from points where synced = 1 and recorded_at < ?', [before]);
}

/** The newest points of a trip, oldest first, for stop detection. */
export async function recentTripPoints(tripId: string, limit: number): Promise<TrackPoint[]> {
  const rows = await (
    await db()
  ).getAllAsync<PointRow>(
    'select * from (select * from points where trip_id = ? order by recorded_at desc limit ?) order by recorded_at',
    [tripId, limit],
  );
  return rows.map(toPoint);
}

async function readValue<T>(key: string): Promise<T | null> {
  const row = await (
    await db()
  ).getFirstAsync<{ value: string }>('select value from kv where key = ?', [key]);
  return row ? (JSON.parse(row.value) as T) : null;
}

async function writeValue(key: string, value: unknown) {
  const database = await db();
  if (value === null) await database.runAsync('delete from kv where key = ?', [key]);
  else
    await database.runAsync('insert or replace into kv (key, value) values (?, ?)', [
      key,
      JSON.stringify(value),
    ]);
}

export const readSession = () => readValue<TrackingSession>('session');
export const writeSession = (session: TrackingSession | null) => writeValue('session', session);

export async function readDismissedStops(tripId: string): Promise<Set<string>> {
  return new Set((await readValue<string[]>(`dismissed:${tripId}`)) ?? []);
}

export async function dismissStop(tripId: string, key: string) {
  const dismissed = await readDismissedStops(tripId);
  dismissed.add(key);
  await writeValue(`dismissed:${tripId}`, [...dismissed]);
}
