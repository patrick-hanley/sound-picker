// node --test tally/
import { test } from "node:test";
import assert from "node:assert/strict";
import { judge } from "./judge.js";

const names = { 1: "owl" };
const one = (...rows) => judge(rows.map((r, i) => ({ player: `p${i}`, recording: "1", guess: "owl", opinion: null, seconds: null, owner: 0, ...r })), names)[1];
const like = (seconds = 3, owner = 0) => ({ opinion: "like", seconds, owner }), bad = (owner = 0) => ({ opinion: "bad", owner });

test("two people liking it is enough, one is not", () => { assert.equal(one(like()).liked, false); assert.equal(one(like(), like()).liked, true); });
test("the owner alone is enough, both ways", () => { assert.equal(one(like(3, 1)).liked, true); assert.equal(one(like(), like(), bad(1)).out, true); assert.equal(one(bad(), bad(), like(3, 1)).liked, true); });
test("one bad does not remove it, two do", () => { assert.equal(one(bad()).out, false); assert.equal(one(bad(), bad()).out, true); });
test("an even split goes nowhere near the toys", () => assert.equal(one(like(), like(), bad(), bad()).liked, false));
test("a noise nobody can name is out even if liked", () => { const r = one(like(), like(), ...Array(18).fill({ guess: "dog" })); assert.equal(r.out, true); assert.equal(r.liked, false); });
test("19 answers do not judge it", () => assert.equal(one(...Array(19).fill({ guess: "dog" })).out, false));
test("length: the owner's, else the middle one", () => { assert.equal(one(like(2), like(5), like(9)).seconds, 5); assert.equal(one(like(2), like(7, 1)).seconds, 7); });
