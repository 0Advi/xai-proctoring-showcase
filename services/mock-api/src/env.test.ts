import assert from "node:assert/strict";
import { parseCorsOrigin, parsePort } from "./env.js";

function run(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

run("parsePort uses fallback", () => {
  assert.equal(parsePort(undefined), 4000);
});

run("parsePort returns valid value", () => {
  assert.equal(parsePort("5050"), 5050);
});

run("parsePort throws on invalid value", () => {
  assert.throws(() => parsePort("abc"));
  assert.throws(() => parsePort("0"));
  assert.throws(() => parsePort("70000"));
});

run("parseCorsOrigin defaults to wildcard", () => {
  assert.equal(parseCorsOrigin(undefined), "*");
  assert.equal(parseCorsOrigin(""), "*");
});

console.log("all mock-api env tests passed");
