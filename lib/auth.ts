import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { refreshAccessToken } from "@/lib/google";
import { upsertUser } from "@/lib/firestore";

// Minimal scopes; all work in OAuth "Testing" mode with up to 100 test users.
const SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.compose", // create drafts + send
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/tasks",
].join(" ");

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true, // required behind Cloud Run's proxy
  providers: [
    Google({
      // clientId/secret are read automatically from AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET
      authorization: {
        params: {
          access_type: "offline",
          prompt: "consent", // force a refresh_token every sign-in
          scope: SCOPES,
        },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account }) {
      // Initial sign-in: capture tokens from the provider.
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token ?? token.refreshToken;
        token.expiresAt = account.expires_at;
        // Persist the refresh token so the proactive cron can act for this user.
        if (token.email && token.refreshToken) {
          try {
            await upsertUser(token.email, { refreshToken: token.refreshToken });
          } catch {
            /* Firestore not configured yet — non-fatal for interactive use. */
          }
        }
        return token;
      }
      // Still valid (60s safety margin).
      if (token.expiresAt && Date.now() < token.expiresAt * 1000 - 60_000) {
        return token;
      }
      // Expired: refresh.
      if (token.refreshToken) {
        try {
          const r = await refreshAccessToken(token.refreshToken);
          token.accessToken = r.accessToken;
          token.expiresAt = r.expiresAt;
          token.error = undefined;
        } catch {
          token.error = "RefreshAccessTokenError";
        }
      }
      return token;
    },
    async session({ session, token }) {
      session.accessToken = token.accessToken;
      session.error = token.error;
      return session;
    },
  },
});
