import { describe, expect, it } from "vitest";
import { PERMISSIONS, hasPermission } from "@/lib/permissions.mjs";

const ACTIONS = new Set(["create", "read", "update", "delete", "approve"]);

describe("permission table", () => {
  it("only uses known actions", () => {
    for (const [role, resources] of Object.entries(PERMISSIONS)) {
      for (const [resource, actions] of Object.entries(resources)) {
        for (const action of actions) expect(ACTIONS.has(action), `${role}.${resource}.${action}`).toBe(true);
      }
    }
  });

  it("gives admins every action they have on any other role", () => {
    for (const resources of Object.values(PERMISSIONS)) {
      for (const [resource, actions] of Object.entries(resources)) {
        for (const action of actions) {
          // Admins approve through the same "approve" action managers and finance use.
          expect(hasPermission("ADMIN", resource, action), `ADMIN ${resource}.${action}`).toBe(true);
        }
      }
    }
  });
});

describe("hasPermission", () => {
  it("refuses unknown roles, resources and actions", () => {
    expect(hasPermission("HACKER", "projects", "read")).toBe(false);
    expect(hasPermission(undefined, "projects", "read")).toBe(false);
    expect(hasPermission("ADMIN", "nonsense", "read")).toBe(false);
    expect(hasPermission("ADMIN", "projects", "launch")).toBe(false);
  });

  it("keeps team members to their own work", () => {
    expect(hasPermission("TEAM_MEMBER", "projects", "read")).toBe(true);
    expect(hasPermission("TEAM_MEMBER", "projects", "create")).toBe(false);
    expect(hasPermission("TEAM_MEMBER", "tasks", "update")).toBe(true);
    expect(hasPermission("TEAM_MEMBER", "tasks", "delete")).toBe(false);
    expect(hasPermission("TEAM_MEMBER", "timesheets", "create")).toBe(true);
    expect(hasPermission("TEAM_MEMBER", "expenses", "approve")).toBe(false);
    expect(hasPermission("TEAM_MEMBER", "users", "update")).toBe(false);
    expect(hasPermission("TEAM_MEMBER", "vendorBills", "read")).toBe(false);
    expect(hasPermission("TEAM_MEMBER", "database", "read")).toBe(false);
  });

  it("lets managers and finance approve expenses, but not sales", () => {
    expect(hasPermission("PROJECT_MANAGER", "expenses", "approve")).toBe(true);
    expect(hasPermission("FINANCE", "expenses", "approve")).toBe(true);
    expect(hasPermission("SALES", "expenses", "approve")).toBe(false);
  });

  it("keeps vendor bills with finance", () => {
    expect(hasPermission("FINANCE", "vendorBills", "create")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "vendorBills", "create")).toBe(false);
    expect(hasPermission("SALES", "vendorBills", "read")).toBe(false);
  });

  it("only lets admins manage users and the database", () => {
    for (const role of ["PROJECT_MANAGER", "TEAM_MEMBER", "SALES", "FINANCE"]) {
      expect(hasPermission(role, "users", "update")).toBe(false);
      expect(hasPermission(role, "users", "delete")).toBe(false);
      expect(hasPermission(role, "database", "read")).toBe(false);
    }
  });
});
