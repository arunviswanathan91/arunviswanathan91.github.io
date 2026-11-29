import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { buildDatabase, PARSERS } from '../src/preview/boot.ts';
import { createPreviewClient } from '../src/preview/client.ts';
import { PREVIEW_USER_ID } from '../src/preview/schema.ts';

// Preview mode (npm run preview-mode) runs the app against the real migrations plus sample data.
// This keeps it working: every migration still applies, the sample data still fits the schema,
// and the stand-in client answers the calls the app makes the way Supabase does.
const root = new URL('../../supabase/', import.meta.url);

test('preview mode builds the real schema with sample data and answers like Supabase', async () => {
  const db = new PGlite({ parsers: PARSERS });
  try {
    await buildDatabase(db, (name) => readFileSync(new URL(`${name}.sql`, root), 'utf8'));
    const sb = createPreviewClient(async () => db);

    const session = (await sb.auth.getSession()).data.session;
    assert.equal(session?.user.id, PREVIEW_USER_ID);

    // reads through the ws_ views, with the filters the app's list() helper uses
    const tasks = await sb.from('ws_tasks').select('*');
    assert.equal(tasks.error, null);
    assert.ok((tasks.data as unknown[]).length >= 6);
    const open = await sb.from('ws_deadlines').select('*').in('status', ['upcoming', 'in_progress']).order('due_date', { ascending: true, nullsFirst: false });
    const dates = (open.data as { due_date: string }[]).map((d) => d.due_date);
    assert.deepEqual(dates, [...dates].sort());
    assert.match(dates[0], /^\d{4}-\d{2}-\d{2}$/);
    const meetings = await sb.from('ws_meetings').select('*').gte('starts_at', new Date(Date.now() - 864e5).toISOString()).order('starts_at');
    assert.match((meetings.data as { starts_at: string }[])[0].starts_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+00:00$/);
    const tx = await sb.from('ws_transactions').select('*').eq('kind', 'expense').limit(1).single();
    assert.equal(typeof (tx.data as { amount: unknown }).amount, 'number');
    const none = await sb.from('ws_tasks').select('*').eq('title', 'no such task').maybeSingle();
    assert.deepEqual([none.data, none.error], [null, null]);
    const counted = await sb.from('ws_habits').select('*', { count: 'exact', head: true });
    assert.equal(counted.count, 4);

    // writes through a view with an instead-of trigger, returning the row
    const made = await sb.from('ws_tasks').insert({ title: 'Check the incubator CO2', status: 'todo', priority: 'medium' }).select().single();
    assert.equal(made.error, null);
    const id = (made.data as { id: string }).id;
    const done = await sb.from('ws_tasks').update({ status: 'done' }).eq('id', id).select().single();
    assert.equal((done.data as { status: string }).status, 'done');

    // deleting moves to Trash, and the trash functions restore it
    assert.equal((await sb.from('ws_tasks').delete().match({ id })).error, null);
    assert.equal((await sb.from('ws_tasks').select('*').eq('id', id).maybeSingle()).data, null);
    const trashed = await sb.from('trash_items').select('*').eq('record_id', id).single();
    assert.equal(trashed.error, null);
    const restored = await sb.rpc('restore_trash_item', { p_trash_id: (trashed.data as { id: string }).id });
    assert.equal(restored.error, null);
    assert.ok((await sb.from('ws_tasks').select('*').eq('id', id).maybeSingle()).data);

    // or(), not(), upsert and one level of embedding
    const either = await sb.from('ws_papers').select('*').or('status.eq.reading,priority.eq.high');
    assert.equal((either.data as unknown[]).length, 2);
    const withRead = await sb.from('ws_papers').select('*').not('started_on', 'is', null);
    assert.equal((withRead.data as unknown[]).length, 2);
    const saved = await sb.from('ws_settings').upsert({ user_id: PREVIEW_USER_ID, default_currency: 'EUR' }, { onConflict: 'user_id' }).select().single();
    assert.equal((saved.data as { default_currency: string }).default_currency, 'EUR');
    const events = await sb.from('publication_stage_events').select('publication_id,from_stage,to_stage,created_at,publications(title)');
    assert.equal(events.error, null);

    // errors come back as { error }, never thrown, unless throwOnError() asks
    const bad = await sb.from('ws_deadlines').insert({ title: ' ', due_date: '2026-12-01' }).select().single();
    assert.ok(bad.error);
    await assert.rejects(async () => { await sb.from('ws_deadlines').insert({ title: ' ', due_date: '2026-12-01' }).throwOnError(); });
  } finally {
    await db.close();
  }
});
