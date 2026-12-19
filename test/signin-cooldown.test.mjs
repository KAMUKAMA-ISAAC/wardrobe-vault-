import test from "node:test";
import assert from "node:assert/strict";
import { nextFailure,remainingSeconds } from "../src/domain/signin-cooldown.mjs";
test("fifth unsuccessful attempt pauses for a minute, tenth for five",()=>{let r;for(let i=0;i<5;i++)r=nextFailure(r,1000);assert.equal(remainingSeconds(r,1000),60);for(let i=0;i<5;i++)r=nextFailure(r,62000);assert.equal(remainingSeconds(r,62000),300);assert.equal(remainingSeconds(r,362000),0);});
