/// <reference types="node" />
import { describe, expect, it } from "vitest";
import { dayEvents, parseCalendar, rangeEvents } from "./calendar";

process.env.TZ = "Europe/Prague";

const ZONES = `BEGIN:VTIMEZONE
TZID:Prague
BEGIN:DAYLIGHT
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
DTSTART:19700329T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
DTSTART:19701025T030000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
END:VTIMEZONE
BEGIN:VTIMEZONE
TZID:Tokyo
BEGIN:STANDARD
TZOFFSETFROM:+0900
TZOFFSETTO:+0900
DTSTART:19700101T000000
END:STANDARD
END:VTIMEZONE`;
let uid = 0;
const event = (lines: string, id = `u${++uid}`) =>
  `BEGIN:VEVENT\nUID:${id}\n${lines.trim()}\nEND:VEVENT`;
const calendar = (...events: string[]) =>
  parseCalendar(
    ["BEGIN:VCALENDAR", "VERSION:2.0", ZONES, ...events, "END:VCALENDAR"]
      .join("\n")
      .replace(/\n/g, "\r\n"),
  );
const on = (date: string, ...events: string[]) =>
  dayEvents([calendar(...events)], date);

describe("dayEvents (KAL-01)", () => {
  it("one event with its local time, also from UTC and another zone", () => {
    const day = "2026-12-23";
    expect(
      on(
        day,
        event(
          "SUMMARY:Zubař\nDTSTART;TZID=Prague:20261223T090000\nDTEND;TZID=Prague:20261223T100000",
        ),
        event(
          "SUMMARY:Hovor\nDTSTART:20261223T150000Z\nDTEND:20261223T153000Z",
        ),
        event(
          "SUMMARY:Tokio\nDTSTART;TZID=Tokyo:20261224T010000\nDURATION:PT1H",
        ),
      ),
    ).toEqual([
      { title: "Zubař", allDay: false, start: "09:00", end: "10:00" },
      { title: "Hovor", allDay: false, start: "16:00", end: "16:30" },
      { title: "Tokio", allDay: false, start: "17:00", end: "18:00" },
    ]);
  });

  it("an all-day event first, its end day is not included", () => {
    const trip = event(
      "SUMMARY:Hory\nDTSTART;VALUE=DATE:20261223\nDTEND;VALUE=DATE:20261225",
    );
    const call = event("SUMMARY:Hovor\nDTSTART:20261223T080000Z");
    const allDay = { title: "Hory", allDay: true, start: null, end: null };
    expect(on("2026-12-23", call, trip)).toEqual([
      allDay,
      { title: "Hovor", allDay: false, start: "09:00", end: null },
    ]);
    expect(on("2026-12-24", trip)).toEqual([allDay]);
    expect(on("2026-12-25", trip)).toEqual([]);
    expect(on("2026-12-22", trip)).toEqual([]);
  });

  it("over midnight: each day shows its own part", () => {
    const party = event(
      "SUMMARY:Silvestr\nDTSTART;TZID=Prague:20261231T200000\nDTEND;TZID=Prague:20270101T030000",
    );
    expect(on("2026-12-31", party)).toMatchObject([
      { start: "20:00", end: null },
    ]);
    expect(on("2027-01-01", party)).toMatchObject([
      { start: null, end: "03:00" },
    ]);
    const untilMidnight = event(
      "SUMMARY:Kino\nDTSTART;TZID=Prague:20261231T200000\nDTEND;TZID=Prague:20270101T000000",
    );
    expect(on("2027-01-01", untilMidnight)).toEqual([]);
  });

  it("weekly: keeps its local time across the clock change", () => {
    const training = event(
      "SUMMARY:Trénink\nDTSTART;TZID=Prague:20260907T180000\nDTEND;TZID=Prague:20260907T193000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE",
    );
    for (const day of ["2026-10-21", "2026-10-26", "2026-12-23"])
      expect(on(day, training), day).toMatchObject([{ start: "18:00" }]);
    expect(on("2026-12-22", training)).toEqual([]);
    expect(on("2026-09-02", training)).toEqual([]);
  });

  it("a deleted, cancelled and moved occurrence", () => {
    const master = event(
      "SUMMARY:Porada\nDTSTART;TZID=Prague:20261201T100000\nDTEND;TZID=Prague:20261201T110000\nRRULE:FREQ=DAILY;UNTIL=20261231T230000Z\nEXDATE;TZID=Prague:20261220T100000",
      "daily",
    );
    const cancelled = event(
      "SUMMARY:Porada\nSTATUS:CANCELLED\nRECURRENCE-ID;TZID=Prague:20261221T100000\nDTSTART;TZID=Prague:20261221T100000\nDTEND;TZID=Prague:20261221T110000",
      "daily",
    );
    // From the 30th back to the 23rd: before the expansion gets to its day.
    const moved = event(
      "SUMMARY:Porada jinde\nRECURRENCE-ID;TZID=Prague:20261230T100000\nDTSTART;TZID=Prague:20261223T140000\nDTEND;TZID=Prague:20261223T150000",
      "daily",
    );
    const all = [master, cancelled, moved];
    expect(on("2026-12-19", ...all)).toHaveLength(1);
    expect(on("2026-12-20", ...all)).toEqual([]);
    expect(on("2026-12-21", ...all)).toEqual([]);
    expect(on("2026-12-23", ...all).map((e) => [e.title, e.start])).toEqual([
      ["Porada", "10:00"],
      ["Porada jinde", "14:00"],
    ]);
    expect(on("2026-12-30", ...all)).toEqual([]);
    expect(on("2027-01-02", ...all)).toEqual([]);
  });

  it("an occurrence without its series still shows (an invitation to one)", () => {
    const only = event(
      "SUMMARY:Host\nRECURRENCE-ID:20261223T090000Z\nDTSTART:20261223T090000Z\nDTEND:20261223T100000Z",
    );
    expect(on("2026-12-23", only)).toMatchObject([{ title: "Host" }]);
  });

  it("puts calendars together, sorted by time", () => {
    const a = calendar(event("SUMMARY:B\nDTSTART:20261223T100000Z"));
    const b = calendar(event("SUMMARY:A\nDTSTART:20261223T070000Z"));
    expect(dayEvents([a, b], "2026-12-23").map((e) => e.title)).toEqual([
      "A",
      "B",
    ]);
  });

  it("one broken event does not hide the others", () => {
    const broken = event("SUMMARY:X\nDTSTART:nonsense\nRRULE:FREQ=NEVER");
    const bare = event("SUMMARY:Bez začátku");
    const good = event("SUMMARY:Dobrá\nDTSTART:20261223T100000Z");
    expect(on("2026-12-23", broken, bare, good)).toMatchObject([
      { title: "Dobrá" },
    ]);
  });

  it("refuses what is not a calendar", () => {
    expect(() => parseCalendar("<html>přihlas se</html>")).toThrow();
  });

  it("a series that started years ago keeps its rhythm and its exceptions", () => {
    // Every second Wednesday from 2020-01-01, once cancelled long ago and once now.
    const course = event(
      "SUMMARY:Kurz\nDTSTART;TZID=Prague:20200101T170000\nDURATION:PT1H\nRRULE:FREQ=WEEKLY;INTERVAL=2\nEXDATE;TZID=Prague:20200115T170000\nEXDATE;TZID=Prague:20261209T170000",
    );
    expect(on("2020-01-15", course)).toEqual([]);
    expect(on("2020-01-29", course)).toMatchObject([{ start: "17:00" }]);
    expect(on("2026-12-09", course)).toEqual([]);
    expect(on("2026-12-16", course)).toEqual([]);
    expect(on("2026-12-23", course)).toMatchObject([{ start: "17:00" }]);
    const ended = event(
      "SUMMARY:Kúra\nDTSTART;TZID=Prague:20200101T080000\nRRULE:FREQ=DAILY;COUNT=10",
    );
    expect(on("2020-01-10", ended)).toHaveLength(1);
    expect(on("2020-01-11", ended)).toEqual([]);
    expect(on("2026-12-23", ended)).toEqual([]);
  });

  it("many old series are still quick", () => {
    const daily = Array.from({ length: 100 }, () =>
      event(
        "SUMMARY:Léky\nDTSTART;TZID=Prague:20160101T080000\nDURATION:PT5M\nRRULE:FREQ=DAILY",
      ),
    );
    const parsed = calendar(...daily);
    const from = performance.now();
    expect(dayEvents([parsed], "2026-12-23")).toHaveLength(100);
    expect(performance.now() - from).toBeLessThan(2000);
  });
});

describe("rangeEvents (KAL-03)", () => {
  it("every day of the range is the same as asked one by one", () => {
    const cal = calendar(
      event(
        "SUMMARY:Weekly\nDTSTART;TZID=Prague:20250106T090000\nDTEND;TZID=Prague:20250106T100000\nRRULE:FREQ=WEEKLY",
      ),
      event(
        "SUMMARY:Trip\nDTSTART;VALUE=DATE:20261230\nDTEND;VALUE=DATE:20270102",
      ),
      event(
        "SUMMARY:Night\nDTSTART;TZID=Prague:20261231T220000\nDTEND;TZID=Prague:20270101T060000",
      ),
    );
    const dates = [
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
    ];
    const range = rangeEvents([cal], dates);
    for (const date of dates)
      expect(range[date]).toEqual(dayEvents([cal], date));
    expect(dates.map((d) => range[d].length)).toEqual([1, 0, 1, 2, 2, 0, 0, 1]);
  });
});
