import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { downloadGroupedHoursCsv, getHoursBalance, getHoursReport } from "../../api/reportsApi";
import { activitiesApi } from "../../api/activitiesApi";
import "../../i18n";
import { ReportsPage } from "../ReportsPage";

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({ user: { role: "Employee", fullName: "Eva Employee" } })
}));

// Shaped exactly like the API's response: one hour type name, already in the caller's language.
vi.mock("../../api/reportsApi", () => ({
  getHoursReport: vi.fn().mockResolvedValue({
    grouping: "Week",
    from: "2026-10-01",
    to: "2026-10-29",
    grandTotalHours: 7.5,
    lines: [
      {
        userId: "u1",
        userFullName: "Eva Employee",
        hourTypeId: "h1",
        hourTypeName: "Work",
        hourTypeColor: "#932e4a",
        periodLabel: "2026-W43",
        periodStart: "2026-10-19",
        periodEnd: "2026-10-25",
        totalHours: 7.5,
        entryCount: 1
      }
    ]
  }),
  getHoursBalance: vi.fn().mockResolvedValue([
    {
      userId: "u1",
      userFullName: "Eva Employee",
      periodLabel: "2026-W43",
      periodStart: "2026-10-19",
      periodEnd: "2026-10-25",
      workedHours: 7.5,
      expectedHours: 37.5,
      differenceHours: -30
    }
  ]),
  getProjectHours: vi.fn().mockResolvedValue([
    { projectId: "p1", projectName: "Website", clientName: "Acme", isBillable: true, totalHours: 6, entryCount: 2 },
    { projectId: "p2", projectName: "Internal", clientName: null, isBillable: false, totalHours: 1.5, entryCount: 1 },
    { projectId: null, projectName: null, clientName: null, isBillable: false, totalHours: 2, entryCount: 1 }
  ]),
  downloadHoursReportCsv: vi.fn(),
  downloadHoursBalanceCsv: vi.fn(),
  downloadTimeEntriesCsv: vi.fn(),
  downloadProjectHoursCsv: vi.fn(),
  // Adds up to the same 9.5h as the hours per project.
  getGroupedHours: vi.fn((by: string) => Promise.resolve(by === "client"
    ? [
        { id: "c1", name: "Acme", projectCount: 1, billableHours: 6, totalHours: 6, entryCount: 2 },
        { id: null, name: null, projectCount: 1, billableHours: 0, totalHours: 3.5, entryCount: 2 }
      ]
    : [
        { id: "a1", name: "Sales", projectCount: 2, billableHours: 4, totalHours: 5, entryCount: 2 },
        { id: null, name: null, projectCount: 1, billableHours: 2, totalHours: 4.5, entryCount: 2 }
      ])),
  downloadGroupedHoursCsv: vi.fn(),
  getHoursBreakdown: vi.fn().mockResolvedValue([])
}));

vi.mock("../../api/activitiesApi", () => ({
  activitiesApi: { getAll: vi.fn().mockResolvedValue([{ id: "a1", name: "Sales", isActive: true }]) }
}));

vi.mock("../../api/leaveApi", () => ({
  getLeaveBalances: vi.fn().mockResolvedValue([
    { userId: "u1", userFullName: "Eva Employee", year: 2026, allowanceHours: 160, usedHours: 112, pendingHours: 16, remainingHours: 32 }
  ])
}));

vi.mock("../../api/projectsApi", () => ({
  projectsApi: {
    getAll: vi.fn().mockResolvedValue([
      { id: "p1", name: "Website", clientId: "c1", clientName: "Acme", isActive: true, totalHoursLifetime: 6, totalHoursThisMonth: 6,
        budgetHours: null, isBillable: true, memberIds: [], canLog: true }
    ])
  }
}));

function renderPage(tab?: "tables", query = "") {
  const params = [tab ? `tab=${tab}` : "", query].filter(Boolean).join("&");
  return render(
    <MemoryRouter initialEntries={[params ? `/reports?${params}` : "/reports"]}>
      <ReportsPage />
    </MemoryRouter>
  );
}

describe("ReportsPage", () => {
  beforeEach(() => localStorage.clear());

  it("opens on the charts, already filled in for this month", async () => {
    renderPage();

    expect(screen.getByRole("tab", { name: "Charts" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("Hours by hour type")).toBeInTheDocument();
    expect(screen.getByText("of 37h 30m scheduled")).toBeInTheDocument();
    expect(screen.getByText("−30h")).toBeInTheDocument();
    // 6h of 9h 30m worked on billable projects
    expect(screen.getByText("Billable").closest(".report-charts__kpi")).toHaveTextContent("63%");
    expect(screen.getByRole("img", { name: "Hours by hour type" })).toBeInTheDocument();
  });

  it("shows someone's own leave as a ring with what's left", async () => {
    renderPage();

    expect(await screen.findByText("Leave in 2026")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Leave in 2026" })).toHaveTextContent("32h");
    expect(screen.getByText("Leave left in 2026")).toBeInTheDocument();
  });

  it("comes back on the tab used last", async () => {
    const { unmount } = renderPage();
    await screen.findByText("Hours by hour type");
    fireEvent.click(screen.getByRole("tab", { name: "Tables" }));
    unmount();

    renderPage();

    expect(screen.getByRole("tab", { name: "Tables" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("Worked vs. expected")).toBeInTheDocument();
  });

  it("switches to the tables with the tab", async () => {
    renderPage();
    await screen.findByText("Hours by hour type");

    fireEvent.click(screen.getByRole("tab", { name: "Tables" }));

    expect(screen.getByRole("tab", { name: "Tables" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Worked vs. expected")).toBeInTheDocument();
    expect(screen.queryByText("Hours by hour type")).not.toBeInTheDocument();
  });

  it("shows the report lines with their hour type", async () => {
    renderPage("tables");

    fireEvent.click(await screen.findByRole("button", { name: "Run report" }));

    expect(await screen.findByText("Work")).toBeInTheDocument();
    expect(screen.getAllByText("Eva Employee")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Download CSV" })).toBeInTheDocument();
  });

  it("shows worked vs. expected per person", async () => {
    renderPage("tables");

    fireEvent.click(await screen.findByRole("button", { name: "Run report" }));

    expect(await screen.findByText("Worked vs. expected")).toBeInTheDocument();
    expect(screen.getByText("37h 30m")).toBeInTheDocument();
    expect(screen.getByText("−30h")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download worked vs. expected (CSV)" })).toBeInTheDocument();
  });

  it("shows the hours per project with how many are billable", async () => {
    renderPage("tables");

    fireEvent.click(await screen.findByRole("button", { name: "Run report" }));

    expect(await screen.findByText("Hours per project")).toBeInTheDocument();
    expect(screen.getByText("6h billable of 9h 30m in total.")).toBeInTheDocument();
    expect(screen.getByText("No project")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download hours per project (CSV)" })).toBeInTheDocument();
  });

  it("limits the report to one project and leaves out worked vs. expected", async () => {
    renderPage("tables");
    // The page fills itself in once on opening; only the run with the filter matters here.
    await waitFor(() => expect(getHoursBalance).toHaveBeenCalled());
    vi.mocked(getHoursBalance).mockClear();

    fireEvent.change(await screen.findByLabelText("Project"), { target: { value: "p1" } });
    fireEvent.click(await screen.findByRole("button", { name: "Run report" }));

    expect(await screen.findByText("Hours per project")).toBeInTheDocument();
    expect(vi.mocked(getHoursReport)).toHaveBeenLastCalledWith(expect.any(String), expect.any(String), "Week", undefined, "p1");
    expect(getHoursBalance).not.toHaveBeenCalled();
    expect(screen.queryByText("Worked vs. expected")).not.toBeInTheDocument();
  });

  it("splits the hours per client on the tables, and downloads that", async () => {
    renderPage("tables");
    await screen.findByRole("heading", { name: "Hours per project" });

    fireEvent.click(screen.getByRole("button", { name: "Client" }));

    expect(await screen.findByRole("heading", { name: "Hours per client" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Client" })).toHaveAttribute("aria-pressed", "true");
    const acme = screen.getByRole("cell", { name: "Acme" }).closest("tr")!;
    expect(acme).toHaveTextContent("Acme16h26h");
    expect(screen.getByRole("cell", { name: "No client" })).toBeInTheDocument();
    expect(screen.getByText("6h billable of 9h 30m in total.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Download hours per client (CSV)" }));
    await waitFor(() => expect(downloadGroupedHoursCsv).toHaveBeenCalledWith("client", expect.any(String), expect.any(String)));
  });

  it("shows the hours per activity and per client on the charts, without a switch", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { name: "Hours per activity" })).toBeInTheDocument();
    expect(screen.getByText("Sales")).toBeInTheDocument();
    expect(screen.getByText("No activity")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Hours per client" })).toBeInTheDocument();
  });

  it("only offers activities when the company has any", async () => {
    vi.mocked(activitiesApi.getAll).mockResolvedValueOnce([]);
    renderPage("tables");
    await screen.findByRole("heading", { name: "Hours per project" });

    expect(screen.getByRole("button", { name: "Client" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Activity" })).not.toBeInTheDocument();
  });
});
