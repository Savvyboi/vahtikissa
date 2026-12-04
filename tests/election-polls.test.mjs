import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const { methodologyUrl, polls } = JSON.parse(
  await readFile(new URL("../data/election-polls.json", import.meta.url), "utf8")
);
const shareCodes = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "other"];

function assertCalendarDate(value, label) {
  assert.match(value, /^\d{4}-\d{2}-\d{2}$/, label);
  const parsed = new Date(`${value}T00:00:00Z`);
  assert.ok(Number.isFinite(parsed.getTime()), label);
  assert.equal(parsed.toISOString().slice(0, 10), value, label);
}

test("election polls retain unique release provenance and valid fieldwork metadata", () => {
  assert.equal(new URL(methodologyUrl).origin, "https://yle.fi");
  assert.ok(polls.length >= 12);

  const ids = new Set();
  const releases = new Set();
  let latestDate = "9999-12-31";
  for (const poll of polls) {
    const { id, publisher, pollster, publishedAt, fieldworkStart, fieldworkEnd } = poll;
    assert.ok(!ids.has(id), id);
    ids.add(id);
    assert.equal(publisher, "Yle", id);
    assert.equal(pollster, "Taloustutkimus", id);
    assert.equal(id, `yle-${publishedAt}`);
    for (const date of [publishedAt, fieldworkStart, fieldworkEnd]) {
      assertCalendarDate(date, id);
    }
    assert.ok(publishedAt < latestDate, id);
    latestDate = publishedAt;
    assert.ok(fieldworkStart <= fieldworkEnd && fieldworkEnd <= publishedAt, id);
    assert.ok(Number.isInteger(poll.sampleSize) && poll.sampleSize > 0, id);
    assert.ok(Number.isInteger(poll.decidedSampleSize) &&
      poll.decidedSampleSize > 0 && poll.decidedSampleSize <= poll.sampleSize, id);
    assert.ok(Number.isFinite(poll.marginOfError) &&
      poll.marginOfError > 0 && poll.marginOfError < 100, id);
    assert.ok(poll.mode.trim(), id);
    assert.equal(poll.population, "mainland-finland-18-plus", id);
    assert.match(poll.sourceUrl, /^https:\/\/yle\.fi\/a\/\d+-\d+$/, id);
    assert.ok(!releases.has(poll.sourceUrl), id);
    releases.add(poll.sourceUrl);
    if (poll.resultsUrl) assert.match(poll.resultsUrl, /^https:\/\/docs\.google\.com\/presentation\/d\/[\w-]+\/htmlpresent$/, id);
    if (poll.resultsReportDate) {
      assert.ok(poll.resultsUrl, id);
      assertCalendarDate(poll.resultsReportDate, id);
      assert.ok(poll.resultsReportDate > publishedAt, id);
      assert.ok(polls.some(report => report.publishedAt === poll.resultsReportDate && report.resultsUrl === poll.resultsUrl), id);
    }
  }
});

test("election polls preserve publisher-rounded shares, including Other", () => {
  for (const { id, shares } of polls) {
    assert.deepEqual(Object.keys(shares).sort(), shareCodes, id);
    const values = Object.values(shares);
    assert.ok(values.every(value => Number.isFinite(value) && value >= 0 && value <= 100), id);
    // Ten published categories at one decimal can accumulate up to 0.5 points of rounding.
    const total = values.reduce((sum, share) => sum + share, 0);
    assert.ok(Math.abs(total - 100) < 0.50001, `${id}: ${total}`);
  }

  const october = polls.find(poll => poll.id === "yle-2026-10-08");
  assert.equal(october.shares.other, 1.9);
  assert.equal(october.shares["02"], 16.5);
  assert.equal(october.shares["03"], 16.3);
  assert.equal(Object.values(october.shares).reduce((sum, share) => sum + share, 0).toFixed(1), "99.8");
});
