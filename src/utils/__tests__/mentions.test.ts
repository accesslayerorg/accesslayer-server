// src/utils/__tests__/mentions.test.ts
import { parseMentions, MAX_MENTIONS, TooManyMentionsError } from "../mentions";

describe("parseMentions", () => {
  it("extracts valid handles", () => {
    expect(parseMentions("hi @alice and @bob_99")).toEqual(["alice", "bob_99"]);
  });
  it("ignores code spans", () => {
    expect(parseMentions("see `@inline` and ```\n@block\n``` then @real")).toEqual(["real"]);
  });
  it("dedupes and lowercases", () => {
    expect(parseMentions("@Alice @alice @ALICE")).toEqual(["alice"]);
  });
  it("rejects handles <3 or >30 chars", () => {
    expect(parseMentions("@ab @averyveryveryveryverylonghandlethatexceeds30")).toEqual([]);
  });
  it(`caps at ${MAX_MENTIONS}`, () => {
    const many = Array.from({ length: 15 }, (_, i) => `@user${i}00`).join(" ");
    expect(parseMentions(many)).toHaveLength(MAX_MENTIONS);
  });
  it("TooManyMentionsError has status 400", () => {
    expect(new TooManyMentionsError().status).toBe(400);
  });
});
