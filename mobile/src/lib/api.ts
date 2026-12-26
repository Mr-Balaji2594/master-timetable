import axios, { AxiosError } from "axios";
import { API_BASE_URL } from "./config";
import { clearToken, getToken } from "./storage";

type AuthFailureHandler = (code?: string, message?: string) => void;

let onAuthFailure: AuthFailureHandler | null = null;

export function registerAuthFailureHandler(handler: AuthFailureHandler) {
    onAuthFailure = handler;
}

export const api = axios.create({
    baseURL: API_BASE_URL,
    timeout: 15000,
    headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
    },
});

api.interceptors.request.use(async (config) => {
    const token = await getToken();
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    async (error: AxiosError<{ code?: string; message?: string }>) => {
        const status = error.response?.status;
        const code = error.response?.data?.code;
        const message = error.response?.data?.message;
        const url = error.config?.url || "";

        const isAuthAttempt =
            url.includes("/auth/login") || url.includes("/auth/totp/verify");

        if (
            !isAuthAttempt &&
            (status === 401 || code === "account_deactivated")
        ) {
            await clearToken();
            onAuthFailure?.(code, message);
        }

        return Promise.reject(error);
    },
);

export function extractApiError(error: unknown): string {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as
            | { message?: string; errors?: Record<string, string[]> }
            | undefined;

        if (data?.errors) {
            const firstKey = Object.keys(data.errors)[0];
            if (firstKey && data.errors[firstKey]?.[0]) {
                return data.errors[firstKey][0];
            }
        }

        if (data?.message) {
            return data.message;
        }

        if (error.message === "Network Error") {
            return "Unable to reach the server. Check your internet connection or API URL.";
        }
    }

    return "Something went wrong. Please try again.";
}
