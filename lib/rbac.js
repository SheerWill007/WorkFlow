import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "./auth";
import prisma from "./prisma";

/**
 * Role-Based Access Control (RBAC) utilities
 */

// Define permissions for each role
export const PERMISSIONS = {
  ADMIN: {
    projects: ['create', 'read', 'update', 'delete'],
    tasks: ['create', 'read', 'update', 'delete'],
    timesheets: ['create', 'read', 'update', 'delete'],
    expenses: ['create', 'read', 'update', 'delete', 'approve'],
    users: ['create', 'read', 'update', 'delete'],
    financials: ['create', 'read', 'update', 'delete'],
    salesOrders: ['create', 'read', 'update', 'delete'],
    purchaseOrders: ['create', 'read', 'update', 'delete'],
    invoices: ['create', 'read', 'update', 'delete'],
    vendorBills: ['create', 'read', 'update', 'delete'],
    payments: ['create', 'read', 'delete'],
    partners: ['create', 'read', 'update', 'delete'],
    products: ['create', 'read', 'update', 'delete'],
    analytics: ['read'],
    database: ['read', 'update', 'delete'],
  },
  PROJECT_MANAGER: {
    projects: ['create', 'read', 'update', 'delete'],
    tasks: ['create', 'read', 'update', 'delete'],
    timesheets: ['read'],
    expenses: ['read', 'approve'],
    users: ['read'],
    financials: ['create', 'read', 'update'],
    salesOrders: ['read', 'update'],
    purchaseOrders: ['read','create'],
    invoices: ['create', 'read', 'update'],
    vendorBills: ['read'],
    payments: ['read'],
    partners: ['read'],
    products: ['read'],
    analytics: ['read'],
  },
  TEAM_MEMBER: {
    projects: ['read'],
    tasks: ['read', 'update'],
    timesheets: ['create', 'read', 'update', 'delete'],
    expenses: ['create', 'read', 'update', 'delete'],
    users: ['read'],
    financials: ['read'],
    invoices: ['read'],
    products: ['read'],
  },
  SALES: {
    projects: ['read'],
    tasks: ['read'],
    timesheets: ['read'],
    expenses: ['read'],
    users: ['read'],
    financials: ['create', 'read', 'update'],
    salesOrders: ['create', 'read', 'update', 'delete'],
    purchaseOrders: ['read','update'],
    invoices: ['create', 'read', 'update', 'delete'],
    payments: ['create', 'read'],
    partners: ['create', 'read', 'update'],
    products: ['create', 'read', 'update'],
    analytics: ['read'],
  },
  FINANCE: {
    projects: ['read'],
    tasks: ['read'],
    timesheets: ['read'],
    expenses: ['read', 'approve'],
    users: ['read'],
    financials: ['create', 'read', 'update', 'delete'],
    salesOrders: ['read'],
    purchaseOrders: ['create', 'read', 'update', 'delete'],
    invoices: ['create', 'read', 'update', 'delete'],
    vendorBills: ['create', 'read', 'update', 'delete'],
    payments: ['create', 'read', 'delete'],
    partners: ['create', 'read', 'update', 'delete'],
    products: ['create', 'read', 'update', 'delete'],
    analytics: ['read'],
  },
};

/**
 * Check if a user has permission to perform an action
 */
export function hasPermission(role, resource, action) {
  const rolePermissions = PERMISSIONS[role];
  if (!rolePermissions) return false;

  const resourcePermissions = rolePermissions[resource];
  if (!resourcePermissions) return false;

  return resourcePermissions.includes(action);
}

/**
 * The signed-in user, loaded fresh from the database on every call.
 * The session cookie only says who is signed in; role and approval always come
 * from the database, so a role change or approval takes effect immediately.
 */
export async function getCurrentUser() {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  const email = session?.user?.email;
  if (!id && !email) return null;

  const user = await prisma.user.findUnique({
    where: id ? { id } : { email },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isApproved: true,
      image: true,
      avatarUrl: true,
      hourlyRate: true,
    },
  });
  if (!user) return null;
  return { ...user, image: user.avatarUrl || user.image };
}

/**
 * Require a signed-in, approved user with a role.
 * Pass { allowUnapproved: true } for the few routes a pending user needs
 * (their own profile and role setup).
 */
export async function requireAuth(req, { allowUnapproved = false } = {}) {
  const user = await getCurrentUser();

  if (!user) {
    return { error: 'Unauthorized', status: 401 };
  }

  if (!allowUnapproved) {
    if (!user.role) {
      return { error: 'Choose your role to continue', status: 403 };
    }
    if (!user.isApproved && user.role !== 'ADMIN') {
      return { error: 'Your account is waiting for admin approval', status: 403 };
    }
  }

  return { user };
}

/**
 * Require an approved user whose role allows `action` on `resource`.
 */
export async function requirePermission(req, resource, action) {
  const authResult = await requireAuth(req);

  if (authResult.error) {
    return authResult;
  }

  const { user } = authResult;

  if (!hasPermission(user.role, resource, action)) {
    return {
      error: 'Forbidden - Insufficient permissions',
      status: 403,
    };
  }

  return { user };
}

/**
 * Route helper that returns a ready-made error response.
 *
 *   const { session, user, response } = await authorize({ roles: ["ADMIN"] });
 *   if (response) return response;
 *
 * Options: resource + action (permission table), roles (allowed roles),
 * allowUnapproved (for profile / role setup).
 */
export async function authorize({ resource, action, roles, allowUnapproved = false } = {}) {
  const result = await requireAuth(null, { allowUnapproved });
  if (result.error) {
    return { response: NextResponse.json({ error: result.error }, { status: result.status }) };
  }

  const { user } = result;
  if (roles && !roles.includes(user.role)) {
    return { response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }
  if (resource && !hasPermission(user.role, resource, action)) {
    return {
      response: NextResponse.json({ error: 'Forbidden - Insufficient permissions' }, { status: 403 }),
    };
  }

  // `session` keeps older route code that reads session.user working.
  return { user, session: { user } };
}

/**
 * Check if user is project manager or admin
 */
export function isProjectManagerOrAdmin(role) {
  return role === 'ADMIN' || role === 'PROJECT_MANAGER';
}

/**
 * Check if user can manage specific project
 */
export async function canManageProject(userId, projectId, prismaClient = prisma) {
  const project = await prismaClient.project.findUnique({
    where: { id: projectId },
    select: { managerId: true },
  });

  return project && project.managerId === userId;
}

/**
 * UI Permission helpers
 */
export const UI_PERMISSIONS = {
  canCreateProject: (role) => hasPermission(role, 'projects', 'create'),
  canEditProject: (role) => hasPermission(role, 'projects', 'update'),
  canDeleteProject: (role) => hasPermission(role, 'projects', 'delete'),

  canCreateTask: (role) => hasPermission(role, 'tasks', 'create'),
  canEditTask: (role) => hasPermission(role, 'tasks', 'update'),
  canDeleteTask: (role) => hasPermission(role, 'tasks', 'delete'),

  canManageTasks: (role) => hasPermission(role, 'tasks', 'create') && hasPermission(role, 'tasks', 'delete'),

  canViewBudget: (role) => hasPermission(role, 'financials', 'read'),
  canEditBudget: (role) => hasPermission(role, 'financials', 'update'),

  canManageSalesOrders: (role) => hasPermission(role, 'salesOrders', 'read'),
  canCreateSalesOrders: (role) => hasPermission(role, 'salesOrders', 'create'),

  canManagePurchaseOrders: (role) => hasPermission(role, 'purchaseOrders', 'read'),
  canCreatePurchaseOrders: (role) => hasPermission(role, 'purchaseOrders', 'create'),

  isTeamMember: (role) => role === 'TEAM_MEMBER',
  isProjectManager: (role) => role === 'PROJECT_MANAGER',
  isAdmin: (role) => role === 'ADMIN',
  isSales: (role) => role === 'SALES',
  isFinance: (role) => role === 'FINANCE',
};
