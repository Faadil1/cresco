import { describe, expect, it } from "vitest";
import { PARENT_LEARNING, initialFamilyPractice, transitionFamilyPractice } from "./family-public-practice";
import { allocationProblems, beatComplete, type AllocateBeat } from "./family-lesson-interactions";
import { PARENT_INTERACTIVE_LESSON_IDS, parentInteractiveLessonFor } from "./family-parent-lesson-catalogue";

const goal = { label: "New bike", target: 60, saved: 0 };

describe("interactive Parent lessons (issue #136)", () => {
  it("cover all seven Parent lessons, each with an objective, two varied activities and the vetted check", () => {
    expect([...PARENT_INTERACTIVE_LESSON_IDS].sort()).toEqual(PARENT_LEARNING.map(l => l.id).sort());
    expect(PARENT_INTERACTIVE_LESSON_IDS).toHaveLength(7);
    for (const vetted of PARENT_LEARNING) {
      const lesson = parentInteractiveLessonFor(vetted.id)!;
      expect(lesson.objective, vetted.id).toBeTruthy();
      expect(lesson.intro, vetted.id).toMatch(/nothing in this lesson changes your Key, a request or your child's progress/i);
      const activities = lesson.beats.filter(b => b.kind !== "check");
      expect(activities.length, vetted.id).toBe(2);
      expect(new Set(activities.map(b => b.kind)).size, `${vetted.id}: two different activity types`).toBe(2);
      const check = lesson.beats.at(-1) as { kind: string; hints: string[] };
      expect(check.kind).toBe("check");
      vetted.choices.forEach((_, i) => expect(Boolean(check.hints[i]), `${vetted.id} hint ${i}`).toBe(i !== vetted.answer));
    }
    expect(parentInteractiveLessonFor("c-save")).toBeNull();
  });

  it("every activity can be completed: sorts have a right group per item, decisions explain every option, plans have a solution", () => {
    for (const id of PARENT_INTERACTIVE_LESSON_IDS) {
      for (const beat of parentInteractiveLessonFor(id)!.beats) {
        if (beat.kind === "sort") {
          const ids = new Set(beat.buckets.map(b => b.id));
          for (const item of beat.items) { expect(ids.has(item.bucket), `${id}/${item.id}`).toBe(true); expect(item.why).toBeTruthy(); }
          expect(beatComplete(beat, { sorted: Object.fromEntries(beat.items.map(i => [i.id, i.bucket])) }, goal)).toBe(true);
          expect(beatComplete(beat, { sorted: {} }, goal)).toBe(false);
        }
        if (beat.kind === "decide") {
          expect(beat.options.length).toBeGreaterThanOrEqual(3);
          for (const option of beat.options) { expect(option.consequence).toBeTruthy(); expect(option.numbers.length).toBeGreaterThan(0); }
        }
        if (beat.kind === "allocate") {
          const a = beat as AllocateBeat;
          expect(allocationProblems(a, Object.fromEntries(a.buckets.map(b => [b.id, b.start]))).length, "starts unsolved").toBeGreaterThan(0);
          expect(allocationProblems(a, { goal: 30, small: 20, ask: 10 })).toEqual([]);
        }
      }
    }
  });

  it("completing a Parent lesson changes only the Parent's own progress, once", () => {
    const before = initialFamilyPractice();
    let s = before;
    for (const id of PARENT_INTERACTIVE_LESSON_IDS) {
      s = transitionFamilyPractice(s, { type: "complete", role: "parent", lessonId: id });
      s = transitionFamilyPractice(s, { type: "complete", role: "parent", lessonId: id });
    }
    expect(s.parentCompleted).toEqual([...PARENT_INTERACTIVE_LESSON_IDS]);
    const strip = (state: typeof s) => ({ ...state, parentCompleted: [], feedback: "" });
    expect(strip(s)).toEqual(strip(before));
  });
});
