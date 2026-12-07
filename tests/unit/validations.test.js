import { describe, expect, it } from "vitest";
import {
  SELF_SELECTABLE_ROLES,
  profileSchema,
  resetPasswordSchema,
  signupApiSchema,
  signupSchema,
  taskSchema,
} from "@/lib/validations";

const person = { name: "Priya Sharma", email: "priya.sharma@acme.in", password: "Str0ng!Pass" };
const issues = (result) => result.error?.issues.map((i) => i.message) ?? [];

describe("sign-up", () => {
  it("never lets people pick ADMIN for themselves", () => {
    expect(SELF_SELECTABLE_ROLES).not.toContain("ADMIN");
    expect(signupApiSchema.safeParse({ ...person, role: "ADMIN" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...person, confirmPassword: person.password, role: "ADMIN" }).success).toBe(false);
  });

  it("defaults the role to team member", () => {
    const result = signupApiSchema.safeParse(person);
    expect(result.success).toBe(true);
    expect(result.data.role).toBe("TEAM_MEMBER");
  });

  it("accepts every self-selectable role", () => {
    for (const role of SELF_SELECTABLE_ROLES) expect(signupApiSchema.safeParse({ ...person, role }).success, role).toBe(true);
  });

  it("requires matching passwords on the form", () => {
    const result = signupSchema.safeParse({ ...person, confirmPassword: "Different1!", role: "SALES" });
    expect(issues(result)).toContain("Passwords do not match");
  });

  it("rejects weak passwords", () => {
    for (const password of ["short1!", "alllowercase1!", "NoNumbers!!", "NoSpecial123", "MyPassword123!"]) {
      expect(signupApiSchema.safeParse({ ...person, password }).success, password).toBe(false);
    }
  });

  it("rejects throwaway and placeholder emails", () => {
    for (const email of ["someone@mailinator.com", "test@acme.in", "ann@example.com", "aaaa@acme.in", "not-an-email"]) {
      expect(signupApiSchema.safeParse({ ...person, email }).success, email).toBe(false);
    }
  });
});

describe("password reset", () => {
  it("needs a real token and a strong password", () => {
    expect(resetPasswordSchema.safeParse({ token: "x".repeat(40), password: "N3w!Sunrise9" }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ token: "short", password: "N3w!Sunrise9" }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ token: "x".repeat(40), password: "weak" }).success).toBe(false);
  });
});

describe("tasks", () => {
  it("only allows the four board statuses", () => {
    expect(taskSchema.safeParse({ title: "Build login page", status: "DONE" }).success).toBe(true);
    expect(taskSchema.safeParse({ title: "Build login page", status: "ARCHIVED" }).success).toBe(false);
  });

  it("flags a big overrun against the estimate", () => {
    const result = taskSchema.safeParse({ title: "Build login page", estimateHours: "10", loggedHours: "16" });
    expect(result.success).toBe(false);
  });
});

describe("profile", () => {
  it("keeps the hourly rate within bounds", () => {
    expect(profileSchema.safeParse({ name: "Priya Sharma", hourlyRate: 1500 }).success).toBe(true);
    expect(profileSchema.safeParse({ name: "Priya Sharma", hourlyRate: 0 }).success).toBe(false);
    expect(profileSchema.safeParse({ name: "Priya Sharma", hourlyRate: 20000 }).success).toBe(false);
  });

  it("has no role field to promote yourself with", () => {
    const result = profileSchema.safeParse({ name: "Priya Sharma", role: "ADMIN" });
    expect(result.success).toBe(true);
    expect(result.data).not.toHaveProperty("role");
  });
});
