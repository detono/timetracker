import type { Client } from "../types";

/** A client name the way names are compared: no surrounding spaces, any case. */
export const normalizeClientName = (name: string) => name.trim().toLocaleLowerCase();

/**
 * The client with exactly this name, ignoring case and spaces. Archived clients only
 * count when the project already has that one, since they can't be picked anew.
 */
export function findClient(clients: Client[], name: string, currentClientId: string | null): Client | undefined {
    const wanted = normalizeClientName(name);
    if (wanted === "") {
        return undefined;
    }

    return clients.find((c) => (c.isActive || c.id === currentClientId) && normalizeClientName(c.name) === wanted);
}
