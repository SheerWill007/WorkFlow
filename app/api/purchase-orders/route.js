import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { priceLines } from "@/lib/documents";
import { logAction, inr } from "@/lib/audit";

/**
 * GET /api/purchase-orders
 * Get all purchase orders (filtered by project if specified)
 */
export async function GET(req) {
  const authResult = await requirePermission(req, 'purchaseOrders', 'read');
  
  if (authResult.error) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }
  
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId');
    const status = searchParams.get('status');
    
    let whereClause = {};
    
    if (projectId && projectId !== 'all') {
      whereClause.projectId = projectId;
    }
    
    if (status && status !== 'all') {
      whereClause.status = status.toUpperCase();
    }
    
    const purchaseOrders = await prisma.purchaseOrder.findMany({
      where: whereClause,
      include: {
        partner: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        project: {
          select: {
            id: true,
            name: true,
            code: true,
            manager: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        requestedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        approvedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        linkedSalesOrder: {
          select: {
            id: true,
            number: true,
            total: true,
            status: true,
          },
        },
        lines: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
              },
            },
          },
        },
        _count: {
          select: {
            lines: true,
            vendorBills: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
    
    return NextResponse.json(purchaseOrders);
  } catch (error) {
    console.error('Error fetching purchase orders:', error);
    return NextResponse.json(
      { error: 'Failed to fetch purchase orders' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/purchase-orders
 * Create a new purchase order
 */
export async function POST(req) {
  try {
    const authResult = await requirePermission(req, 'purchaseOrders', 'create');
    
    if (authResult.error) {
      console.error("Permission denied:", authResult);
      return NextResponse.json(
        { error: authResult.error },
        { status: authResult.status }
      );
    }
    
    const { user } = authResult;
    
    const body = await req.json();
    console.log("Received purchase order data:", body);
    
    const {
      number,
      partnerId,
      projectId,
      date,
      expectedDate,
      status,
      currency,
      note,
      lines,
      subtotal,
      taxTotal,
      total,
    } = body;
    
    // Validate required fields
    if (!number) {
      return NextResponse.json(
        { error: 'Purchase order number is required' },
        { status: 400 }
      );
    }
    
    // Check if number already exists
    const existing = await prisma.purchaseOrder.findUnique({
      where: { number },
    });
    
    if (existing) {
      return NextResponse.json(
        { error: 'Purchase order number already exists' },
        { status: 400 }
      );
    }
    
    // Build purchase order data
    const priced = priceLines(lines || []);
    const purchaseOrderData = {
      number,
      partnerId: partnerId || null,
      projectId: projectId || null,
      date: date ? new Date(date) : new Date(),
      expectedDate: expectedDate ? new Date(expectedDate) : null,
      status: status || 'DRAFT',
      currency: currency || 'INR',
      note: note || null,
      // Totals are always computed here from quantity × unit price, never trusted from the browser.
      subtotal: priced.subtotal,
      taxTotal: priced.taxTotal,
      total: priced.total,
      requestedById: user.id,
      requestedAt: new Date(),
    };
    
    
    // Create purchase order with lines and activity log
    const purchaseOrder = await prisma.purchaseOrder.create({
      data: {
        ...purchaseOrderData,
        lines: priced.lines.length > 0 ? { create: priced.lines } : undefined,
        activities: {
          create: {
            userId: user.id,
            action: 'CREATED',
            comment: `Purchase order ${number} created`,
            metadata: {
              total: parseFloat(total) || 0,
              status: status || 'DRAFT',
            },
          },
        },
      },
      include: {
        partner: true,
        project: true,
        requestedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        approvedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        lines: {
          include: {
            product: true,
          },
        },
        activities: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
              },
            },
          },
        },
      },
    });
    
    console.log("Purchase order created successfully:", purchaseOrder.id);
    await logAction({ user: user, action: "CREATE", entity: "PurchaseOrder", entityId: purchaseOrder.id, summary: `Created purchase order ${purchaseOrder.number} (${inr(purchaseOrder.total)})` });
    return NextResponse.json(purchaseOrder, { status: 201 });
  } catch (error) {
    console.error('Error creating purchase order:', error);
    console.error('Error stack:', error.stack);
    return NextResponse.json(
      { error: 'Failed to create purchase order', message: error.message, details: error.toString() },
      { status: 500 }
    );
  }
}
