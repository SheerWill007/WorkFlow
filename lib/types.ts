import { DefaultSession } from "next-auth";
import { 
  User as PrismaUser,
  Project as PrismaProject,
  Task as PrismaTask,
  Partner as PrismaPartner,
  SalesOrder as PrismaSalesOrder,
  PurchaseOrder as PrismaPurchaseOrder,
  CustomerInvoice as PrismaCustomerInvoice,
  VendorBill as PrismaVendorBill,
  Expense as PrismaExpense,
  Timesheet as PrismaTimesheet,
  Product as PrismaProduct,
  Payment as PrismaPayment,
  Role,
  ProjectStatus,
  TaskStatus,
  Priority,
  DocumentStatus,
  PartnerType,
} from "@prisma/client";

// Re-export Prisma model types
export type {
  PrismaUser as User,
  PrismaProject as Project,
  PrismaTask as Task,
  PrismaPartner as Partner,
  PrismaSalesOrder as SalesOrder,
  PrismaPurchaseOrder as PurchaseOrder,
  PrismaCustomerInvoice as CustomerInvoice,
  PrismaVendorBill as VendorBill,
  PrismaExpense as Expense,
  PrismaTimesheet as Timesheet,
  PrismaProduct as Product,
  PrismaPayment as Payment,
  Role,
  ProjectStatus,
  TaskStatus,
  Priority,
  DocumentStatus,
  PartnerType,
};

// NextAuth session augmentation
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role | null;
      email: string;
      name?: string | null;
      image?: string | null;
      isApproved: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    id: string;
    role?: Role | null;
    email: string;
    name?: string | null;
    image?: string | null;
    isApproved?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: Role | null;
    email: string;
    name?: string | null;
    picture?: string | null;
    isApproved: boolean;
    refreshedAt?: number;
  }
}

// API Response types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface ApiError {
  success: false;
  error: string;
  message?: string;
}

export interface ApiSuccess<T = any> {
  success: true;
  data: T;
  message?: string;
}

// Pagination types
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// Form types
export interface FormState {
  success?: boolean;
  error?: string;
  errors?: Record<string, string[]>;
}
