import { describe, expect, it } from "vitest";
import { checkinContent, dueCheckin, type CheckinSettings } from "./checkin";
import { formatMoney } from "./money";

const TODAY = "2026-11-12";
const none: CheckinSettings = {
  checkin_morning: null,
  checkin_evening: null,
  checkin_sent_morning: null,
  checkin_sent_evening: null,
};
const set = (change: Partial<CheckinSettings>) => ({
  ...none,
  checkin_morning: "07:30",
  ...change,
});

describe("dueCheckin (HAB-07, plan F5 F5, R3)", () => {
  it("P1: due at the set time", () => {
    expect(dueCheckin(TODAY, "07:30:00", set({}))).toBe("morning");
  });

  it("P2: a window of 2 minutes, not before", () => {
    expect(dueCheckin(TODAY, "07:31:59", set({}))).toBe("morning");
    expect(dueCheckin(TODAY, "07:32:00", set({}))).toBeNull();
    expect(dueCheckin(TODAY, "07:29:59", set({}))).toBeNull();
  });

  it("P3: at most once a day", () => {
    expect(
      dueCheckin(TODAY, "07:30:00", set({ checkin_sent_morning: TODAY })),
    ).toBeNull();
    expect(
      dueCheckin(
        TODAY,
        "07:30:00",
        set({ checkin_sent_morning: "2026-11-11" }),
      ),
    ).toBe("morning");
  });

  it("P4: a missing key means the default 21:00", () => {
    expect(dueCheckin(TODAY, "21:00:30", none)).toBe("evening");
    expect(dueCheckin(TODAY, "07:30:10", none)).toBe("morning");
  });

  it("P5: an empty value turns it off", () => {
    expect(
      dueCheckin(TODAY, "07:30:00", set({ checkin_morning: "" })),
    ).toBeNull();
  });

  it("P21: the window does not run over midnight", () => {
    expect(
      dueCheckin("2026-11-13", "00:00:30", set({ checkin_evening: "23:59" })),
    ).toBeNull();
    expect(
      dueCheckin(TODAY, "23:59:30", set({ checkin_evening: "23:59" })),
    ).toBe("evening");
  });
});

describe("checkinContent (CALC-12)", () => {
  const habit = (name: string, logged = false, auto = false) => ({
    name,
    logged,
    auto,
  });

  it("P6: morning counts loggable habits and shows the limit", () => {
    const { title, body } = checkinContent({
      kind: "morning",
      habits: [
        habit("Čtení"),
        habit("Pitný režim"),
        habit("Den bez utrácení", false, true),
      ],
      money: {
        source: "money",
        plan: { state: "left", perDay: 26539, left: 26539 },
      },
      spentToday: 0,
      reviewDue: false,
    });
    expect(title).toBe("Dobré ráno");
    expect(body).toContain("2 návyky");
    expect(body).toContain(formatMoney(26539));
    expect(formatMoney(26539)).toContain("265,39");
  });

  it("CALC-14: missing money is said as missing, never as a negative amount", () => {
    const input = { habits: [], spentToday: 0, reviewDue: false };
    const plan = { state: "short", missing: 500000 } as const;
    const text = (source: "money" | "budget") =>
      checkinContent({ ...input, kind: "morning", money: { source, plan } })
        .body;
    expect(text("money")).toContain(
      `Do dalšího příjmu chybí ${formatMoney(500000)}`,
    );
    expect(text("budget")).toContain("strop je překročený");
    expect(text("money")).not.toContain("-");
  });

  it("P7: morning without a budget and without habits", () => {
    const { body } = checkinContent({
      kind: "morning",
      habits: [],
      money: null,
      spentToday: 0,
      reviewDue: false,
    });
    expect(body).toContain("žádný návyk");
    expect(body).not.toContain("Kč");
  });

  it("P8: evening lists habits without a log and today's spending", () => {
    const { body } = checkinContent({
      kind: "evening",
      habits: [
        habit("Čtení"),
        habit("Spánek", true),
        habit("Pitný režim"),
        habit("Den bez utrácení", false, true),
      ],
      money: null,
      spentToday: 75900,
      reviewDue: false,
    });
    expect(body).toContain("Čtení, Pitný režim");
    expect(body).not.toContain("Den bez utrácení");
    expect(body).toContain(formatMoney(75900));
    expect(formatMoney(75900)).toContain("759");
  });

  it("P9: evening with everything logged only sums up the day", () => {
    const { body } = checkinContent({
      kind: "evening",
      habits: [habit("Čtení", true)],
      money: null,
      spentToday: 0,
      reviewDue: false,
    });
    expect(body).not.toContain("Čtení");
    expect(body).toContain("Všechny návyky");
    expect(body).toContain(formatMoney(0));
  });

  it("REV-01: Sunday evening without a review asks for it, morning does not", () => {
    const input = { habits: [], money: null, spentToday: 0, reviewDue: true };
    expect(checkinContent({ ...input, kind: "evening" }).body).toContain(
      "ohlédni se za týdnem",
    );
    expect(checkinContent({ ...input, kind: "morning" }).body).not.toContain(
      "ohlédni",
    );
    expect(
      checkinContent({ ...input, kind: "evening", reviewDue: false }).body,
    ).not.toContain("ohlédni");
  });

  it("NFR-06 (G8): a locked app gives away nothing", () => {
    for (const kind of ["morning", "evening"] as const) {
      const { body } = checkinContent({
        kind,
        habits: [habit("Čtení")],
        money: {
          source: "money",
          plan: { state: "left", perDay: 26539, left: 26539 },
        },
        spentToday: 75900,
        reviewDue: true,
        locked: true,
      });
      expect(body).toContain("Odemkni");
      expect(body).not.toMatch(/Čtení|Kč|\d/);
    }
  });
});

describe("DEN-01 in the evening check-in (CALC-12)", () => {
  const input = {
    habits: [],
    money: null,
    spentToday: 0,
    reviewDue: false,
    journalDue: true,
  };

  it("asks for the missing entry in the evening only", () => {
    expect(checkinContent({ ...input, kind: "evening" }).body).toContain(
      "deník",
    );
    expect(checkinContent({ ...input, kind: "morning" }).body).not.toContain(
      "deník",
    );
    expect(
      checkinContent({ ...input, kind: "evening", journalDue: false }).body,
    ).not.toContain("deník");
  });

  it("a locked app does not mention it (NFR-06)", () => {
    expect(
      checkinContent({ ...input, kind: "evening", locked: true }).body,
    ).not.toContain("deník");
  });
});

it("FIN-16: with money hidden no reminder mentions it", () => {
  const input = {
    habits: [],
    money: null,
    spentToday: 12300,
    reviewDue: false,
    moneyHidden: true,
  };
  expect(checkinContent({ ...input, kind: "evening" }).body).not.toContain(
    "123",
  );
});

describe("the diary reminder of its own (NAS-02)", () => {
  it("is off until it gets a time", () => {
    expect(dueCheckin(TODAY, "20:30:00", none)).toBeNull();
    const on = set({ checkin_journal: "20:30" });
    expect(dueCheckin(TODAY, "20:30:00", on)).toBe("journal");
    expect(
      dueCheckin(TODAY, "20:30:00", { ...on, checkin_sent_journal: TODAY }),
    ).toBeNull();
  });

  it("at the same time as the evening one both come, one after the other", () => {
    const both = set({ checkin_evening: "21:00", checkin_journal: "21:00" });
    expect(dueCheckin(TODAY, "21:00:00", both)).toBe("evening");
    expect(
      dueCheckin(TODAY, "21:00:30", { ...both, checkin_sent_evening: TODAY }),
    ).toBe("journal");
  });

  it("only asks for the diary, a locked app stays silent about it", () => {
    const input = { kind: "journal" as const, habits: [], money: null };
    const rest = { spentToday: 5000, reviewDue: true };
    expect(checkinContent({ ...input, ...rest })).toEqual({
      title: "Deník",
      body: "Napiš pár slov do deníku.",
    });
    expect(checkinContent({ ...input, ...rest, locked: true }).body).toBe(
      "Odemkni Daypane a podívej se na dnešek.",
    );
  });
});
