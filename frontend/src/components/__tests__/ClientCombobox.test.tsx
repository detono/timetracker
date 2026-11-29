import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import "../../i18n";
import { ClientCombobox } from "../ClientCombobox";
import { findClient } from "../../utils/clients";
import type { Client } from "../../types";

const client = (id: string, name: string, isActive = true): Client =>
  ({ id, name, externalId: null, isActive, projectCount: 0, totalHoursThisMonth: 0 });

const clients = [client("c1", "Thovelko"), client("c2", "Thovelko Logistics"), client("c3", "Viallant"), client("c4", "Acme", false)];

function Harness({ onChange = () => {} }: { onChange?: (v: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <label>
      Client
      <ClientCombobox value={value} clients={clients} onChange={(v) => { setValue(v); onChange(v); }} />
    </label>
  );
}

describe("ClientCombobox", () => {
  it("suggests active clients that match what you type", () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole("combobox", { name: "Client" }), { target: { value: "thov" } });

    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Thovelko", "Thovelko Logistics", "Create client “thov”"]);
  });

  it("leaves out archived clients", () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "acm" } });

    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Create client “acm”"]);
  });

  it("offers no new client when the name already exists, whatever the case", () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: " viallant " } });

    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Viallant"]);
  });

  it("picks a suggestion with the mouse or the keyboard", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const input = screen.getByRole("combobox");

    fireEvent.change(input, { target: { value: "thov" } });
    fireEvent.mouseDown(screen.getByRole("option", { name: "Thovelko Logistics" }));
    expect(onChange).toHaveBeenLastCalledWith("Thovelko Logistics");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "via" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: "Viallant" }).id);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenLastCalledWith("Viallant");
  });

  it("closes on Escape", () => {
    render(<Harness />);
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "thov" } });

    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-expanded", "false");
  });
});

describe("findClient", () => {
  it("matches a name ignoring case and spaces", () => {
    expect(findClient(clients, "  THOVELKO ", null)?.id).toBe("c1");
    expect(findClient(clients, "Thov", null)).toBeUndefined();
    expect(findClient(clients, "", null)).toBeUndefined();
  });

  it("only matches an archived client when the project already has it", () => {
    expect(findClient(clients, "Acme", null)).toBeUndefined();
    expect(findClient(clients, "Acme", "c4")?.id).toBe("c4");
  });
});
