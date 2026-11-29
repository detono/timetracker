import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import "../../i18n";
import { MemoryRouter } from "react-router-dom";
import { CompanyPage } from "../CompanyPage";
import { ConfirmProvider } from "../../components/ConfirmDialog";
import { getCompany, updateCompany } from "../../api/companyApi";

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({ user: { role: "Employer" }, updateTenantName: vi.fn() })
}));

const company = { name: "Acme", street: null, postalCode: null, city: null, countryCode: null, region: null };

vi.mock("../../api/companyApi", () => ({
  getCompany: vi.fn(),
  updateCompany: vi.fn(),
  getPublicHolidays: vi.fn().mockResolvedValue([])
}));

async function open(monthLockDay: number | null) {
  vi.mocked(getCompany).mockResolvedValue({ ...company, monthLockDay });
  vi.mocked(updateCompany).mockImplementation(async (c) => c);
  render(
    <MemoryRouter>
      <ConfirmProvider>
        <CompanyPage />
      </ConfirmProvider>
    </MemoryRouter>
  );
  return screen.findByLabelText("Months are complete by");
}

async function saveWith(value: string, field: HTMLElement) {
  fireEvent.change(field, { target: { value } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
  return vi.mocked(updateCompany).mock.calls[0][0].monthLockDay;
}

describe("Month lock day", () => {
  beforeEach(() => vi.mocked(updateCompany).mockClear());

  it("saves the chosen day", async () => {
    const field = await open(null);
    expect(field).toHaveValue("");
    expect(await saveWith("5", field)).toBe(5);
  });

  it("sends 0 for no fixed day, since leaving it out changes nothing", async () => {
    const field = await open(5);
    expect(field).toHaveValue("5");
    expect(await saveWith("", field)).toBe(0);
  });
});
