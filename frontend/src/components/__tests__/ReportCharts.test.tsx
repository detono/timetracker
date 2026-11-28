import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "../../i18n";
import { ReportCharts } from "../ReportCharts";
import type { GroupedHoursLine, HoursBalanceLine, HoursBreakdownCell, HoursReport, LeaveBalance, ReportSplits } from "../../types";

const report: HoursReport = {
  grouping: "Week",
  from: "2026-11-01",
  to: "2026-11-16",
  grandTotalHours: 8,
  lines: [
    {
      userId: "u1", userFullName: "Luz", hourTypeId: "h1", hourTypeName: "Work", hourTypeColor: "#932e4a",
      periodLabel: "2026-W46", periodStart: "2026-11-09", periodEnd: "2026-11-15", totalHours: 8, entryCount: 1
    }
  ]
};

const balance = (over: Partial<HoursBalanceLine>): HoursBalanceLine => ({
  userId: "u1", userFullName: "Luz", periodLabel: "2026-W44", periodStart: "2026-11-01", periodEnd: "2026-11-01",
  workedHours: 0, expectedHours: 0, differenceHours: 0, ...over
});

const leave = (over: Partial<LeaveBalance>): LeaveBalance => ({
  userId: "u1", userFullName: "Luz", year: 2026, allowanceHours: 40, usedHours: 23, pendingHours: 0, remainingHours: 17, ...over
});

/** Nothing logged on projects, clients or activities: none of their charts. */
const noSplits: ReportSplits = {
  projectLines: [], clientLines: [], activityLines: [], activityPeriods: [], clientPeriods: [], activityPeople: []
};

function renderCharts(balanceLines: HoursBalanceLine[], leaveLines: LeaveBalance[]) {
  render(<ReportCharts report={report} balance={balanceLines} splits={noSplits} leave={leaveLines} leaveYear={2026} />);
}

const grouped = (id: string | null, name: string | null, totalHours: number): GroupedHoursLine =>
  ({ id, name, projectCount: 1, billableHours: 0, totalHours, entryCount: 1 });
const cell = (id: string | null, name: string | null, columnKey: string, columnLabel: string, totalHours: number): HoursBreakdownCell =>
  ({ id, name, columnKey, columnLabel, totalHours });

/** Two people, two clients, two activities, over two weeks. */
const splits: ReportSplits = {
  projectLines: [
    { projectId: "p1", projectName: "SSO", clientName: "Vaillant", isBillable: true, totalHours: 6, entryCount: 2 },
    { projectId: "p2", projectName: "InstaMobile 2.0", clientName: "Vaillant", isBillable: true, totalHours: 2, entryCount: 1 },
    { projectId: "p3", projectName: "Shop", clientName: "Thovelko", isBillable: false, totalHours: 2, entryCount: 1 }
  ],
  clientLines: [grouped("c1", "Vaillant", 8), grouped("c2", "Thovelko", 2)],
  activityLines: [grouped("a1", "Development", 7), grouped("a2", "Support", 3)],
  activityPeriods: [cell("a1", "Development", "2026-11-02", "2026-W45", 7), cell("a2", "Support", "2026-11-09", "2026-W46", 3)],
  clientPeriods: [cell("c1", "Vaillant", "2026-11-02", "2026-W45", 8), cell("c2", "Thovelko", "2026-11-09", "2026-W46", 2)],
  activityPeople: [cell("a1", "Development", "u1", "Luz", 7), cell("a2", "Support", "u2", "Marcella", 3)]
};

describe("ReportCharts", () => {
  it("says how far someone went over their leave allowance", () => {
    renderCharts([], [leave({}), leave({ userId: "u2", userFullName: "Marcella", usedHours: 48, remainingHours: -8 })]);

    expect(screen.getByText("17h left")).toBeInTheDocument();
    expect(screen.getByText("8h over the allowance")).toBeInTheDocument();
  });

  it("shows one's own leave over the allowance as a minus", () => {
    renderCharts([], [leave({ usedHours: 48, remainingHours: -8 })]);

    expect(screen.getByRole("img", { name: "Leave in 2026" })).toHaveTextContent("−8hover");
  });

  it("draws no schedule line for a period with nothing scheduled", () => {
    const { container } = render(
      <ReportCharts report={report} leave={null} leaveYear={2026} splits={noSplits}
        balance={[balance({}), balance({ periodLabel: "2026-W46", periodStart: "2026-11-09", periodEnd: "2026-11-15", workedHours: 8, expectedHours: 40, differenceHours: -32 })]} />
    );

    expect(container.querySelectorAll(".report-charts__target")).toHaveLength(1);
  });

  it("leaves out the charts of what the company doesn't use", () => {
    renderCharts([], []);

    expect(screen.queryByRole("heading", { name: "Hours per activity" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Who works on what" })).not.toBeInTheDocument();
  });

  it("shows the share per activity and client, the clients' projects, and who works on what", () => {
    render(<ReportCharts report={report} balance={[]} splits={splits} leave={null} leaveYear={2026} />);

    const activities = screen.getByRole("region", { name: "Hours per activity" });
    expect(within(activities).getByText("Development").closest("li")).toHaveTextContent("Development7h70%");
    expect(screen.getByRole("region", { name: "Hours per client" })).toHaveTextContent("Vaillant8h80%");
    expect(screen.getByRole("region", { name: "Clients and projects" })).toHaveTextContent("Vaillant: 8h (SSO 6h, InstaMobile 2.0 2h)");

    const matrix = screen.getByRole("table");
    expect(within(matrix).getByRole("row", { name: /Marcella/ })).toHaveTextContent("Marcella–3h3h");
  });

  it("switches the trend between activities and clients", () => {
    render(<ReportCharts report={report} balance={[]} splits={splits} leave={null} leaveYear={2026} />);

    expect(screen.getByRole("heading", { name: "Hours per activity over time" })).toBeInTheDocument();
    expect(screen.getByText("W45: Development 7h")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Client" }));
    expect(screen.getByRole("heading", { name: "Hours per client over time" })).toBeInTheDocument();
    expect(screen.getByText("W45: Vaillant 8h")).toBeInTheDocument();
  });
});
