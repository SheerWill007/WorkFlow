/**
 * Who can do what. Pure data, so both server routes (lib/rbac.js) and
 * browser pages can import it.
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
