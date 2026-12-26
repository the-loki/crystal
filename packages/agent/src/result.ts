export type ErrorCode =
  | "NOT_FOUND"
  | "INVALID_ARGUMENT"
  | "STALE_REVISION"
  | "STALE_CURSOR"
  | "EXECUTION_FAILED"
  | "INVALID_RESULT";

export interface Failure {
  ok: false;
  error: { code: ErrorCode; message: string; path?: string };
}

export type Result<T> = { ok: true; value: T } | Failure;

export function success<T>(value: T) {
  return { ok: true as const, value };
}

export function failure(code: ErrorCode, message: string, path?: string): Failure {
  return { ok: false, error: { code, message, ...(path === undefined ? {} : { path }) } };
}
