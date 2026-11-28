import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "../../i18n";
import { ListView } from "../ListView";
import type { TimeEntry } from "../../types";

const entry: TimeEntry = {
  id: "e1", userId: "u1", userFullName: "Eva", hourTypeId: "h1", projectId: null, localizedHourTypeNames: { en: "Work" },
  hourTypeColor: "#932e4a", workDate: "2026-09-14", startTime: "09:00:00", endTime: "12:00:00", breakMinutes: 0,
  durationHours: 3, notes: null, projectName: null, location: null, latitude: null, longitude: null,
  activityId: null, activityName: null
};

// The list draws each entry twice (cards for phones, a table for wider screens); use the first.
const openMenu = () => fireEvent.click(screen.getAllByRole("button", { name: "Actions" })[0]);
const menuItems = () => screen.getAllByRole("menuitem").map((item) => item.textContent);

describe("ListView", () => {
  it("offers to copy an entry next to editing and deleting it", () => {
    const onCopy = vi.fn();
    render(<ListView entries={[entry]} onEdit={vi.fn()} onCopy={onCopy} onDelete={vi.fn()} />);

    openMenu();
    expect(menuItems()).toEqual(["Edit", "Copy", "Delete"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy" }));
    expect(onCopy).toHaveBeenCalledWith(entry);
  });

  it("still lets you copy an entry in a locked month, but nothing else", () => {
    render(<ListView entries={[entry]} onEdit={vi.fn()} onCopy={vi.fn()} onDelete={vi.fn()} isLocked={() => true} />);

    expect(screen.getAllByText("Locked").length).toBeGreaterThan(0);
    openMenu();
    expect(menuItems()).toEqual(["Copy"]);
  });

  it("shows only the lock on a locked entry that can't be copied", () => {
    render(<ListView entries={[entry]} onEdit={vi.fn()} onDelete={vi.fn()} isLocked={() => true} />);

    expect(screen.queryByRole("button", { name: "Actions" })).not.toBeInTheDocument();
  });
});
