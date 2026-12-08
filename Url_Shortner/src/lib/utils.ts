import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { v4 as uuidv4 } from 'uuid';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Generates a random alphanumeric string of specified length (default 8).
 * Uses cryptographically secure random values with A-Z, a-z, and 0-9.
 */
export function generateRandomSlug(): string {
  // const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  // const array = new Uint8Array(length);
  // crypto.getRandomValues(array);
  return uuidv4();
}

