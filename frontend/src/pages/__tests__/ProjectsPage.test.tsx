import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "../../i18n";
import { ProjectsPage } from "../ProjectsPage";
import { projectsApi } from "../../api/projectsApi";
import { clientsApi } from "../../api/clientsApi";
import { activitiesApi } from "../../api/activitiesApi";

const project = {
  id: "p1", name: "Website", clientId: "c1", clientName: "Acme", isActive: true, totalHoursLifetime: 132, totalHoursThisMonth: 12,
  budgetHours: 120, isBillable: true, memberIds: ["u1", "u2"], canLog: false
};

vi.mock("../../api/projectsApi", () => ({
  projectsApi: {
    getAll: vi.fn(),
    create: vi.fn().mockResolvedValue("p2"),
    update: vi.fn().mockResolvedValue(undefined),
    toggleStatus: vi.fn(),
    getBreakdown: vi.fn().mockResolvedValue([{ userId: "u1", employeeName: "Mia Member", totalHours: 2.5 }])
  }
}));

const acme = { id: "c1", name: "Acme", externalId: "A-1", isActive: true, projectCount: 1, totalHoursThisMonth: 12 };

vi.mock("../../api/clientsApi", () => ({
  clientsApi: {
    getAll: vi.fn(),
    create: vi.fn().mockResolvedValue("c2"),
    update: vi.fn().mockResolvedValue(undefined),
    toggleStatus: vi.fn().mockResolvedValue(undefined)
  }
}));

vi.mock("../../api/activitiesApi", () => ({
  activitiesApi: {
    getAll: vi.fn().mockResolvedValue([{ id: "a1", name: "Sales", isActive: true }, { id: "a2", name: "Old", isActive: false }]),
    create: vi.fn().mockResolvedValue("a3"),
    rename: vi.fn().mockResolvedValue(undefined),
    toggleStatus: vi.fn().mockResolvedValue(undefined)
  }
}));

vi.mock("../../api/usersApi", () => ({
  getAllUsers: vi.fn().mockResolvedValue([
    { id: "u1", firstName: "Mia", lastName: "Member", email: "", role: "Employee", supervisorId: null, isActive: true, tracksHours: true },
    { id: "u2", firstName: "Otto", lastName: "Other", email: "", role: "Employee", supervisorId: null, isActive: true, tracksHours: true },
    { id: "u3", firstName: "Lea", lastName: "Left", email: "", role: "Employee", supervisorId: null, isActive: false, tracksHours: true }
  ])
}));

describe("ProjectsPage", () => {
  beforeEach(() => {
    vi.mocked(projectsApi.getAll).mockResolvedValue([project]);
    vi.mocked(projectsApi.create).mockClear();
    vi.mocked(clientsApi.getAll).mockResolvedValue([acme]);
    vi.mocked(clientsApi.create).mockClear();
  });

  const renderPage = (url = "/projects") =>
    render(<MemoryRouter initialEntries={[url]}><ProjectsPage /></MemoryRouter>);

  it("shows the budget used, billable and who can log", async () => {
    renderPage();

    expect(await screen.findByText("110% of 120h")).toBeInTheDocument();
    expect(screen.getByText("110% of 120h").closest(".budget")).toHaveClass("budget--over");
    expect(screen.getByText("Billable · Only 2 people")).toBeInTheDocument();
  });

  it("creates a project for chosen people only, and needs at least one", async () => {
    renderPage();
    await screen.findByText("Website");

    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Shop" } });
    fireEvent.change(screen.getByLabelText("Budget (hours)"), { target: { value: "40" } });
    fireEvent.click(screen.getByLabelText("Billable"));
    fireEvent.click(screen.getByLabelText("Only these people"));
    expect(screen.queryByLabelText(/Lea Left/)).not.toBeInTheDocument();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create project" })));
    expect(screen.getByText("Choose at least one person, or let everyone log hours on it.")).toBeInTheDocument();
    expect(projectsApi.create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText("Otto Other"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create project" })));
    expect(projectsApi.create).toHaveBeenCalledWith({
      name: "Shop", clientId: null, clientName: null, budgetHours: 40, isBillable: true, memberIds: ["u2"]
    });
  });

  it("sends an existing client by id, and a new one by name", async () => {
    renderPage();
    await screen.findByText("Website");
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Shop" } });

    fireEvent.change(screen.getByRole("combobox", { name: "Client" }), { target: { value: " acme " } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create project" })));
    expect(projectsApi.create).toHaveBeenLastCalledWith(expect.objectContaining({ clientId: "c1", clientName: null }));

    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Shop" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Client" }), { target: { value: "Viallant" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create project" })));
    expect(projectsApi.create).toHaveBeenLastCalledWith(expect.objectContaining({ clientId: null, clientName: "Viallant" }));
  });

  it("lists and adds clients on the Clients tab", async () => {
    renderPage("/projects?tab=clients");

    const row = (await screen.findByText("A-1")).closest("tr")!;
    expect(within(row).getByText("Acme")).toBeInTheDocument();
    expect(within(row).getByText("12h")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Client name"), { target: { value: "Viallant" } });
    fireEvent.change(screen.getByLabelText("Accounting code"), { target: { value: "" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Add client" })));
    expect(clientsApi.create).toHaveBeenCalledWith({ name: "Viallant", externalId: null });
  });

  it("filters the breakdown on dates", async () => {
    renderPage();
    await screen.findByText("Website");

    fireEvent.click(screen.getByRole("button", { name: "Actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "View details" }));
    expect(await screen.findByText("Mia Member")).toBeInTheDocument();
    expect(projectsApi.getBreakdown).toHaveBeenLastCalledWith("p1", "", "");

    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-03-01" } });
    expect(projectsApi.getBreakdown).toHaveBeenLastCalledWith("p1", "2026-03-01", "");
    await screen.findByText("Mia Member");
    fireEvent.click(screen.getByRole("button", { name: "All time" }));
    expect(projectsApi.getBreakdown).toHaveBeenLastCalledWith("p1", "", "");
    await screen.findByText("Mia Member");
  });

  it("lists, adds and archives activities on the Activities tab", async () => {
    renderPage("/projects?tab=activities");

    const sales = (await screen.findByText("Sales")).closest("tr")!;
    expect(within(sales).getByText("Active")).toBeInTheDocument();
    expect(within(screen.getByText("Old").closest("tr")!).getByText("Archived")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Activity name"), { target: { value: " Permit " } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Add activity" })));
    expect(activitiesApi.create).toHaveBeenCalledWith("Permit");

    fireEvent.click(within(sales).getByRole("button", { name: "Actions" }));
    await act(async () => fireEvent.click(screen.getByRole("menuitem", { name: "Archive" })));
    expect(activitiesApi.toggleStatus).toHaveBeenCalledWith("a1", false);
  });
});
