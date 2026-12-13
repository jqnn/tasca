import { TRPCError } from "@trpc/server";
import { ZodError } from "zod";

/**
 * Error codes of the REST API. They are part of the public contract
 * (see the OpenAPI document), so only add new ones.
 */
export const API_ERROR_STATUS = {
  BAD_REQUEST: 400,
  VALIDATION_ERROR: 400,
  INVALID_JSON: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  UNSUPPORTED_MEDIA_TYPE: 415,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
} as const;

export type ApiErrorCode = keyof typeof API_ERROR_STATUS;

export type ApiErrorIssue = { path: string; message: string };

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly issues?: ApiErrorIssue[],
  ) {
    super(message);
    this.name = "ApiError";
  }

  get status() {
    return API_ERROR_STATUS[this.code];
  }
}

const DEFAULT_MESSAGES: Record<ApiErrorCode, string> = {
  BAD_REQUEST: "The request is invalid.",
  VALIDATION_ERROR: "The request failed validation.",
  INVALID_JSON: "The request body is not valid JSON.",
  UNAUTHORIZED: "A valid API key is required.",
  FORBIDDEN: "You are not allowed to do this.",
  NOT_FOUND: "The resource does not exist.",
  METHOD_NOT_ALLOWED: "This method is not allowed on this resource.",
  CONFLICT: "The request conflicts with the current state of the resource.",
  UNSUPPORTED_MEDIA_TYPE: "The request body must be application/json.",
  TOO_MANY_REQUESTS:
    "Too many requests. Retry after the number of seconds in the Retry-After header.",
  INTERNAL_SERVER_ERROR: "An unexpected error occurred.",
};

export function apiError(code: ApiErrorCode, message?: string) {
  return new ApiError(code, message ?? DEFAULT_MESSAGES[code]);
}

export function issuesOf(error: ZodError, prefix?: string): ApiErrorIssue[] {
  return error.issues.map((issue) => ({
    path: [prefix, ...issue.path]
      .filter((part) => part !== undefined)
      .join("."),
    message: issue.message,
  }));
}

export function validationError(error: ZodError, prefix?: string) {
  return new ApiError(
    "VALIDATION_ERROR",
    DEFAULT_MESSAGES.VALIDATION_ERROR,
    issuesOf(error, prefix),
  );
}

/** Procedure messages that use internal names, in the API's terms. */
const REST_MESSAGES: Record<string, string> = {
  "Invalid editor.":
    "Invalid assigneeId: the user is not a member of the project's team.",
  "Invalid status.": "Invalid statusId: the status belongs to another project.",
};

/** tRPC error codes the procedures throw, mapped to REST codes. */
const TRPC_CODES: Partial<Record<TRPCError["code"], ApiErrorCode>> = {
  BAD_REQUEST: "BAD_REQUEST",
  PARSE_ERROR: "BAD_REQUEST",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  // e.g. "the project is completed": the resource's state forbids the change
  PRECONDITION_FAILED: "CONFLICT",
};

/**
 * Turns anything thrown by a handler into an {@link ApiError}. Messages of
 * unexpected errors are not exposed.
 */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof ZodError) return validationError(error);

  if (error instanceof TRPCError) {
    if (error.cause instanceof ZodError) {
      return validationError(error.cause);
    }
    const code = TRPC_CODES[error.code];
    if (code) {
      // tRPC fills `message` with the code when none was given
      const message =
        error.message && error.message !== error.code
          ? (REST_MESSAGES[error.message] ?? error.message)
          : DEFAULT_MESSAGES[code];
      return new ApiError(code, message);
    }
  }

  if (!process.env.VITEST) {
    console.error("[api] Unexpected error:", error);
  }
  return apiError("INTERNAL_SERVER_ERROR");
}
