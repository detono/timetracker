import type { Client, ClientInput } from "../types";
import { apiClient } from "./client";

export const clientsApi = {
    getAll: async (includeInactive = false): Promise<Client[]> => {
        const response = await apiClient.get<Client[]>("/clients", { params: { includeInactive } });
        return response.data;
    },

    create: async (payload: ClientInput): Promise<string> => {
        const response = await apiClient.post<string>("/clients", payload);
        return response.data;
    },

    update: async (id: string, payload: ClientInput): Promise<void> => {
        await apiClient.put(`/clients/${id}`, { id, ...payload });
    },

    toggleStatus: async (id: string, isActive: boolean): Promise<void> => {
        await apiClient.patch(`/clients/${id}/status`, isActive, {
            headers: { "Content-Type": "application/json" }
        });
    }
};
