import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { retryFetch } from "../src/lib/retryFetch.ts";

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const future = () => reply(401, { code: "PGRST303", message: "JWT issued at future", details: null, hint: null });

function client(replies: (() => Response)[]) {
  const sent: unknown[] = [];
  const send = (async (_url: unknown, init?: RequestInit) => {
    sent.push(init?.body);
    return replies[Math.min(sent.length, replies.length) - 1]();
  }) as typeof fetch;
  const sb = createClient("http://localhost", "key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: retryFetch(send, [1, 1]) },
  });
  return { sb, sent };
}

test("a save refused as issued in the future is sent again unchanged", async () => {
  const { sb, sent } = client([future, future, () => reply(201, [{ id: "1" }])]);
  const { data, error } = await sb.from("tasks").insert({ title: "a" }).select();
  assert.equal(error, null);
  assert.deepEqual(data, [{ id: "1" }]);
  assert.equal(sent.length, 3);
  assert.equal(sent[2], sent[0]);
});

test("it gives up after the last wait and reports the error", async () => {
  const { sb, sent } = client([future]);
  const { error } = await sb.from("tasks").select();
  assert.equal(error?.message, "JWT issued at future");
  assert.equal(sent.length, 3);
});

test("other refusals are not retried", async () => {
  const { sb, sent } = client([() => reply(401, { code: "PGRST303", message: "JWT expired" })]);
  const { error } = await sb.from("tasks").select();
  assert.equal(error?.message, "JWT expired");
  assert.equal(sent.length, 1);
});
