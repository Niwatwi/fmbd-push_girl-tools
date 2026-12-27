import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { verifyUserSessionToken } from "@/utils/session-token";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // รีเฟรช auth session
  await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  if (pathname === "/admin-users.html") {
    return NextResponse.redirect(new URL("/admin/users", request.url));
  }
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/dev") ||
    pathname.startsWith("/customer-portal")
  ) {
    const session = await verifyUserSessionToken(
      request.cookies.get("user_session")?.value,
    );

    if (!session) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    if (pathname.startsWith("/admin") && session.role !== "admin") {
      return NextResponse.redirect(
        new URL(session.role === "dev" ? "/dev" : "/", request.url),
      );
    }
    if (pathname.startsWith("/dev") && session.role !== "dev") {
      return NextResponse.redirect(
        new URL(session.role === "admin" ? "/admin" : "/", request.url),
      );
    }
    if (
      pathname.startsWith("/customer-portal") &&
      session.role === "dev"
    ) {
      return NextResponse.redirect(new URL("/dev", request.url));
    }
    if (
      pathname.startsWith("/customer-portal") &&
      session.role !== "admin" &&
      String(session.company_tag || "")
        .trim()
        .toUpperCase() !== "CUSTOMER"
    ) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
