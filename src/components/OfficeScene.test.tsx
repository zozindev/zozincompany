// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDefaultState } from "../../server/domain/default-state";
import { OfficeScene } from "./OfficeScene";

describe("OfficeScene", () => {
  it("renders all employees and reports selection", () => {
    const onSelect = vi.fn();
    const state = createDefaultState();
    render(
      <OfficeScene
        employees={state.employees}
        onSelectEmployee={onSelect}
        projects={[]}
        selectedEmployeeIds={[]}
      />
    );

    expect(screen.getAllByRole("button")).toHaveLength(20);
    fireEvent.click(screen.getByRole("button", { name: /이서준/ }));
    expect(onSelect).toHaveBeenCalledWith("employee-01", false);
  });
});
