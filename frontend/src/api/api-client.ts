/**
 * Axios API client configured for the FastAPI backend.
 */

import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15_000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

// Request interceptor — add timestamp, auth if needed
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // Could add request ID, auth tokens, etc. here
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — normalize error shape
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response) {
      // Backend returns { error: { code, message, details } }
      const data = error.response.data as { error?: { code: string; message: string; details?: Record<string, unknown> } };
      const message = data?.error?.message ?? error.message;
      const code = data?.error?.code ?? `HTTP_${error.response.status}`;
      const normalizedError = new Error(message) as Error & {
        code: string;
        status: number;
        details?: Record<string, unknown>;
      };
      normalizedError.code = code;
      normalizedError.status = error.response.status;
      normalizedError.details = data?.error?.details;
      return Promise.reject(normalizedError);
    }
    // Network error
    const networkError = new Error(error.message ?? "Network error") as Error & {
      code: string;
      status: 0;
    };
    networkError.code = "NETWORK_ERROR";
    networkError.status = 0;
    return Promise.reject(networkError);
  }
);

/** Check if an error is an API error (has status/code). */
export function isApiError(error: unknown): error is Error & { code: string; status: number } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    "status" in error
  );
}