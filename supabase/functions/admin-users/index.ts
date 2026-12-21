// Supabase Edge Function: admin-users
// Handles privileged Admin user invitations (email) and user deletion via Service Role key.
// Deploy: `supabase functions deploy admin-users`

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function makeClubInviteCode(len = 10): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return `HR-${out}`;
}

interface AdminUsersBody {
  action: "invite_email" | "delete_user";
  email?: string;
  displayName?: string;
  userId?: string;
  redirectTo?: string;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ error: "Supabase environment variables are not configured." }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: caller },
      error: authErr,
    } = await callerClient.auth.getUser();

    if (authErr || !caller) {
      return new Response(
        JSON.stringify({ error: "Unauthorized caller." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: callerProfile, error: profErr } = await callerClient
      .from("profiles")
      .select("role")
      .eq("id", caller.id)
      .single();

    if (profErr || callerProfile?.role !== "admin") {
      return new Response(
        JSON.stringify({ error: "Admin privileges required." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const body = (await req.json()) as AdminUsersBody;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    if (body.action === "invite_email") {
      const email = body.email?.trim();
      if (!email) {
        return new Response(
          JSON.stringify({ error: "Email is required." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const rawRedirectTo = body.redirectTo?.trim();
      const safeRedirectTo =
        rawRedirectTo && (rawRedirectTo.startsWith("https://") || rawRedirectTo.startsWith("http://"))
          ? rawRedirectTo
          : undefined;

      const inviteCode = makeClubInviteCode();
      const { data: createdInvite, error: inviteRowErr } = await adminClient
        .from("club_invites")
        .insert({
          code: inviteCode,
          email,
          invited_by: caller.id,
          status: "pending",
        })
        .select("id, code")
        .single();

      if (inviteRowErr || !createdInvite) {
        return new Response(
          JSON.stringify({
            error: inviteRowErr?.message || "Failed to create club invite record.",
          }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
        data: {
          display_name: body.displayName?.trim() || email.split("@")[0],
          invite_code: createdInvite.code,
        },
        ...(safeRedirectTo ? { redirectTo: safeRedirectTo } : {}),
      });

      if (error) {
        await adminClient
          .from("club_invites")
          .delete()
          .eq("id", createdInvite.id)
          .eq("status", "pending");

        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({ ok: true, user: data.user }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (body.action === "delete_user") {
      const targetUserId = body.userId?.trim();
      if (!targetUserId) {
        return new Response(
          JSON.stringify({ error: "userId is required." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      if (targetUserId === caller.id) {
        return new Response(
          JSON.stringify({ error: "Admins cannot delete their own active account." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const { error } = await adminClient.auth.admin.deleteUser(targetUserId);
      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({ ok: true, deletedUserId: targetUserId }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({ error: "Unknown action." }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unexpected error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
