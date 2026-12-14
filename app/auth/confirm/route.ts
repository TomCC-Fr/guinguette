import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");

  // Une invitation doit toujours passer par le formulaire de création du mot de passe.
  if (!tokenHash || type !== "invite") {
    return NextResponse.redirect(new URL("/login?error=activation", request.url));
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (values: { name: string; value: string; options: CookieOptions }[]) => {
          values.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        },
      },
    },
  );

  // Vérifie le jeton et crée la session sur l'appareil du salarié.
  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: type as EmailOtpType,
  });

  if (error) {
    return NextResponse.redirect(new URL("/login?error=activation", request.url));
  }

  // Ne pas envoyer directement vers le planning : le salarié doit d'abord définir son mot de passe.
  return NextResponse.redirect(new URL("/auth/activation", request.url));
}
