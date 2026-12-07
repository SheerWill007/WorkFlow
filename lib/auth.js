import { PrismaAdapter } from "@auth/prisma-adapter";
import prisma from "./prisma";
import bcrypt from "bcryptjs";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { applyEnvFallbacks } from "./env-fallbacks.mjs";

// On Vercel production, sign-in uses the production domain even if NEXTAUTH_URL is unset.
applyEnvFallbacks();

/** Google sign-in is offered only when its credentials are configured. */
export const isGoogleAuthEnabled = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);

export const authOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    ...(isGoogleAuthEnabled
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            authorization: {
              params: {
                prompt: "consent",
                access_type: "offline",
                response_type: "code",
              },
            },
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email and password required");
        }

        // Emails are matched case-insensitively ("Priya@X.com" == "priya@x.com").
        const user = await prisma.user.findFirst({
          where: { email: { equals: credentials.email.trim(), mode: "insensitive" } }
        });

        if (!user || !user.password) {
          throw new Error("Invalid credentials");
        }

        const isPasswordValid = await bcrypt.compare(
          credentials.password,
          user.password
        );

        if (!isPasswordValid) {
          throw new Error("Invalid credentials");
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          image: user.avatarUrl || user.image,
          isApproved: user.isApproved
        };
      }
    })
  ],
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  pages: {
    signIn: "/login",
    error: "/login", // Error code passed in query string as ?error=
    newUser: "/auth/role-setup", // Redirect new OAuth users here
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      try {
        if (!account) return true;
        
        // Handle OAuth sign-ins (Google)
        if (account.provider === "google") {
          // Check if user exists with this email
          const existingUser = await prisma.user.findUnique({
            where: { email: user.email },
            include: { accounts: true }
          }).catch(err => {
            console.error("Database error in signIn:", err);
            return null;
          });

          if (existingUser) {
            // Existing user logging in with OAuth
            // Check if this Google account is already linked
            const accountExists = existingUser.accounts?.some(
              acc => acc.provider === "google" && acc.providerAccountId === account.providerAccountId
            );

            if (!accountExists) {
              // Link the Google account to existing user
              await prisma.account.create({
                data: {
                  userId: existingUser.id,
                  type: account.type,
                  provider: account.provider,
                  providerAccountId: account.providerAccountId,
                  refresh_token: account.refresh_token,
                  access_token: account.access_token,
                  expires_at: account.expires_at,
                  token_type: account.token_type,
                  scope: account.scope,
                  id_token: account.id_token,
                  session_state: account.session_state,
                }
              }).catch(err => {
                console.error("Error creating account link:", err);
              });
            }
            
            // Update user info from Google
            await prisma.user.update({
              where: { id: existingUser.id },
              data: {
                name: user.name || existingUser.name,
                image: user.image || existingUser.image,
                emailVerified: new Date(),
              }
            }).catch(err => {
              console.error("Error updating user:", err);
            });
            
            // Existing user - update the user object to include role and approval status
            user.role = existingUser.role;
            user.isApproved = existingUser.isApproved;
          }
          // New OAuth user - will be created by adapter without a role (NULL)
          // isApproved will default to false
          // They will be redirected to /auth/role-setup via pages.newUser config
          
          return true;
        }
        
        // Allow credentials sign-ins
        if (account.provider === "credentials") {
          // Fetch user from database to get approval status
          const dbUser = await prisma.user.findUnique({
            where: { email: user.email },
            select: { isApproved: true, role: true }
          }).catch(err => {
            console.error("Error fetching user in signIn:", err);
            return null;
          });
          
          if (dbUser) {
            user.isApproved = dbUser.isApproved;
            user.role = dbUser.role;
          }
          
          return true;
        }
        
        return true;
      } catch (error) {
        console.error("Error in signIn callback:", error);
        // Allow sign-in to proceed even if there's an error
        return true;
      }
    },
    async jwt({ token, user, trigger }) {
      // Initial sign in
      if (user) {
        token.id = user.id;
        token.role = user.role ?? null;
        token.email = user.email;
        token.name = user.name;
        token.picture = user.image;
        token.isApproved = user.isApproved ?? false;
        token.refreshedAt = Date.now();
      }

      // Role, approval, name and picture always come from the database, never from
      // the browser. Refresh them on update() and at most once a minute otherwise,
      // so an admin's approval or role change shows up without signing out.
      const stale = !token.refreshedAt || Date.now() - token.refreshedAt > 60 * 1000;
      if ((trigger === "update" || stale) && (token.id || token.email)) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: token.id ? { id: token.id } : { email: token.email },
            select: { id: true, role: true, isApproved: true, name: true, image: true, avatarUrl: true },
          });
          if (dbUser) {
            token.id = dbUser.id;
            token.role = dbUser.role;
            token.isApproved = dbUser.isApproved;
            token.name = dbUser.name;
            token.picture = dbUser.avatarUrl || dbUser.image;
          } else {
            // The account was deleted: strip access from this session.
            token.role = null;
            token.isApproved = false;
          }
          token.refreshedAt = Date.now();
        } catch (error) {
          console.error("Error refreshing user in jwt callback:", error);
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (token) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.email = token.email;
        session.user.name = token.name;
        session.user.image = token.picture;
        session.user.isApproved = token.isApproved;
      }
      return session;
    },
  },
  debug: process.env.NEXTAUTH_DEBUG === "1",
  secret: process.env.NEXTAUTH_SECRET,
};

// Helper function to hash passwords
export async function hashPassword(password) {
  const salt = await bcrypt.genSalt(10);
  return await bcrypt.hash(password, salt);
}

// Helper function to verify passwords
export async function verifyPassword(password, hashedPassword) {
  return await bcrypt.compare(password, hashedPassword);
}
