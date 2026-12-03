import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.ts";

test("/health reports the build version", async () => {
  const res = await createApp().request("/health");
  assert.equal(res.status, 200);
  const body = (await res.json()) as { status: string; version: string };
  assert.equal(body.status, "ok");
  assert.ok(body.version.length > 0);
});
