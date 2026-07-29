import { describe, expect, it } from "vitest";
import { createDefaultState } from "../server/domain/default-state.js";

describe("default company state", () => {
  it("starts with exactly 20 distinct enabled employees", () => {
    const state = createDefaultState();
    expect(state.employees).toHaveLength(20);
    expect(new Set(state.employees.map((employee) => employee.id))).toHaveLength(20);
    expect(new Set(state.employees.map((employee) => employee.name))).toHaveLength(20);
    expect(state.employees.every((employee) => employee.enabled)).toBe(true);
    expect(state.settings.maxConcurrentTurns).toBe(3);
  });
});
