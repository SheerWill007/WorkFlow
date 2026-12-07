import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, findUnique } = vi.hoisted(() => ({ getServerSession: vi.fn(), findUnique: vi.fn() }));

vi.mock("next-auth", () => ({ getServerSession }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/prisma", () => ({ default: { user: { findUnique } } }));

const { authorize, requireAuth, requirePermission } = await import("@/lib/rbac");

function signedInAs(user) {
  getServerSession.mockResolvedValue({ user: { id: "u1", email: "someone@acme.in", role: "ADMIN", isApproved: true } });
  findUnique.mockResolvedValue(user && { id: "u1", email: "someone@acme.in", name: "Someone", image: null, avatarUrl: null, hourlyRate: 0, ...user });
}

beforeEach(() => {
  getServerSession.mockReset();
  findUnique.mockReset();
});

describe("requireAuth", () => {
  it("is 401 without a session", async () => {
    getServerSession.mockResolvedValue(null);
    expect(await requireAuth()).toEqual({ error: "Unauthorized", status: 401 });
  });

  it("is 401 when the session's user no longer exists", async () => {
    signedInAs(null);
    expect((await requireAuth()).status).toBe(401);
  });

  it("trusts the database, not the session, for role and approval", async () => {
    // The session cookie above claims an approved ADMIN; the database says otherwise.
    signedInAs({ role: "TEAM_MEMBER", isApproved: false });
    const result = await requireAuth();
    expect(result.status).toBe(403);
    expect(result.error).toMatch(/approval/i);
  });

  it("asks people without a role to choose one", async () => {
    signedInAs({ role: null, isApproved: false });
    expect((await requireAuth()).error).toMatch(/role/i);
  });

  it("lets pending users through only where allowed", async () => {
    signedInAs({ role: "SALES", isApproved: false });
    const result = await requireAuth(null, { allowUnapproved: true });
    expect(result.user).toMatchObject({ id: "u1", role: "SALES" });
  });

  it("does not hold admins up for approval", async () => {
    signedInAs({ role: "ADMIN", isApproved: false });
    expect((await requireAuth()).user.role).toBe("ADMIN");
  });
});

describe("requirePermission", () => {
  it("checks the permission table", async () => {
    signedInAs({ role: "TEAM_MEMBER", isApproved: true });
    expect((await requirePermission(null, "projects", "read")).user).toBeDefined();
    expect(await requirePermission(null, "projects", "delete")).toMatchObject({ status: 403 });
  });
});

describe("authorize", () => {
  it("returns a ready-made 403 response for the wrong role", async () => {
    signedInAs({ role: "FINANCE", isApproved: true });
    const { response } = await authorize({ roles: ["ADMIN"] });
    expect(response.status).toBe(403);
  });

  it("returns the user and a session-shaped object when allowed", async () => {
    signedInAs({ role: "FINANCE", isApproved: true });
    const result = await authorize({ resource: "vendorBills", action: "create" });
    expect(result.response).toBeUndefined();
    expect(result.user.role).toBe("FINANCE");
    expect(result.session.user).toBe(result.user);
  });

  it("returns 401 when signed out", async () => {
    getServerSession.mockResolvedValue(null);
    const { response } = await authorize({ resource: "projects", action: "read" });
    expect(response.status).toBe(401);
  });
});
