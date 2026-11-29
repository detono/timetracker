import type { Activity } from "../types";
import { apiClient } from "./client";

export const activitiesApi = {
    /** The active activities; employers can ask for the archived ones too. */
    getAll: async (includeInactive = false): Promise<Activity[]> => {
        const response = await apiClient.get<Activity[]>("/activities", { params: { includeInactive } });
        return response.data;
    },

    create: async (name: string): Promise<string> => {
        const response = await apiClient.post<string>("/activities", { name });
        return response.data;
    },

    rename: async (id: string, name: string): Promise<void> => {
        await apiClient.put(`/activities/${id}`, { id, name });
    },

    toggleStatus: async (id: string, isActive: boolean): Promise<void> => {
        await apiClient.patch(`/activities/${id}/status`, isActive, {
            headers: { "Content-Type": "application/json" }
        });
    }
};
