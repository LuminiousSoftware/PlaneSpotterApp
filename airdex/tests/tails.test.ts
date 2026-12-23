import {test} from "node:test";
import assert from "node:assert/strict";
import {readTails} from "../src/registration";
import {fleet} from "../src/fleet";

test("OCR suggestions normalize separators and retain distinct readings",()=>{
  assert.deepEqual(readTails(["OO – SNA","oo-sna","Airbus A320","N123AB","D-AIXX","OH-LWA"]),["OO-SNA","N123AB","D-AIXX","OH-LWA"]);
  assert.deepEqual(readTails(["FLIGHT","N123456","N0","N1234AB","EC-","A320-200"]),[]);
});
test("100 distinct practice types",()=>assert.equal(new Set(fleet.map(t=>t.icao)).size,100));
