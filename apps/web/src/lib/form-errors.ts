import { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './api';

export function applyApiErrors<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
): boolean {
  if (!(err instanceof ApiError) || !err.errors) return false;
  let applied = false;
  for (const [key, messages] of Object.entries(err.errors)) {
    if (Array.isArray(messages) && messages[0] && key !== '_form') {
      setError(key as Path<T>, { message: messages[0] });
      applied = true;
    }
  }
  return applied;
}