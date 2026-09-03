import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

export const ADMIN_COOKIE = "examkit_admin";
export const ADMIN_EMAIL = "admin@examkit.local";
export const ADMIN_USER_ID = "local-admin";
export const ADMIN_COOKIE_VALUE = "1";

export function getAdminPassword() {
  return process.env.ADMIN_PASSWORD?.trim() || null;
}

export function isAdminPasswordRequired() {
  return process.env.NODE_ENV === "production" || Boolean(getAdminPassword());
}

export function isAdminBypassEnabled() {
  if (process.env.NODE_ENV !== "production") {
    return true;
  }

  return Boolean(getAdminPassword());
}

export function hasAdminCookie(request: NextRequest) {
  return request.cookies.get(ADMIN_COOKIE)?.value === ADMIN_COOKIE_VALUE;
}

export async function isAdminSession() {
  const cookieStore = await cookies();
  return cookieStore.get(ADMIN_COOKIE)?.value === ADMIN_COOKIE_VALUE;
}

export async function createAdminSession() {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE, ADMIN_COOKIE_VALUE, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearAdminSession() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE);
}

export function verifyAdminPassword(password: string) {
  const expected = getAdminPassword();

  if (process.env.NODE_ENV === "production" && !expected) {
    return false;
  }

  if (expected) {
    return password === expected;
  }

  return true;
}
