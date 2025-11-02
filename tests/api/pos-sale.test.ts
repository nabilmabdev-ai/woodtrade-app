// tests/api/pos-sale.test.ts

import { prisma } from '@/lib/prisma';
import { test, expect, describe, beforeAll, afterAll } from '@jest/globals';
import { Company, User, CashRegister, CashRegisterSession, ProductVariant, Product } from '@prisma/client';

describe('POS Sale API', () => {
  let company: Company & { contacts: { id: string }[] };
  let user: User;
  let cashRegister: CashRegister;
  let cashRegisterSession: CashRegisterSession;
  let productVariant: ProductVariant;
  let product: Product;

  beforeAll(async () => {
    // Create a test user
    user = await prisma.user.create({
      data: {
        email: `testuser-sale-${Date.now()}@example.com`,
        name: 'Test User Sale',
        role: 'ADMIN',
      },
    });

    // Create a test company
    company = await prisma.company.create({
      data: {
        name: 'Test Company for POS Sale',
        contacts: {
          create: {
            firstName: 'Test',
            lastName: 'Contact',
          },
        },
      },
      include: { contacts: true },
    });
    
    // Create a customer account for the company
    await prisma.customerAccount.create({
      data: {
        companyId: company.id,
        balance: 0,
      },
    });

    // Create a test cash register and session
    cashRegister = await prisma.cashRegister.create({
      data: {
        name: `Test Register Sale ${Date.now()}`,
        type: 'SALES',
      },
    });

    cashRegisterSession = await prisma.cashRegisterSession.create({
      data: {
        cashRegisterId: cashRegister.id,
        openedByUserId: user.id,
        openingBalance: 100,
      },
    });

    // Create a test product
    product = await prisma.product.create({
        data: {
            sku: `TEST-SKU-POS-SALE-${Date.now()}`,
            name: 'Test Product POS Sale',
        }
    });

    productVariant = await prisma.productVariant.create({
        data: {
            productId: product.id,
            unit: 'piece',
            sku: `VAR-SKU-POS-SALE-${Date.now()}`,
            price: 10.00,
            stock: 100,
        }
    });
  });

  afterAll(async () => {
    // Clean up the test data
    const order = await prisma.customerOrder.findFirst({ where: { companyId: company.id }});
    if (order) {
        await prisma.orderLine.deleteMany({ where: { orderId: order.id }});
        const invoice = await prisma.invoice.findFirst({ where: { orderId: order.id }});
        if (invoice) {
          await prisma.paymentAllocation.deleteMany({ where: { invoiceId: invoice.id }});
          await prisma.payment.deleteMany({ where: { invoiceId: invoice.id }});
          await prisma.invoice.deleteMany({ where: { orderId: order.id }});
        }
        await prisma.customerOrder.delete({ where: { id: order.id }});
    }

    const account = await prisma.customerAccount.findUnique({ where: { companyId: company.id } });
    if (account) {
        await prisma.customerAccountTransaction.deleteMany({ where: { accountId: account.id }});
        await prisma.customerAccount.delete({ where: { companyId: company.id }});
    }

    await prisma.contact.deleteMany({ where: { companyId: company.id }});
    await prisma.company.delete({ where: { id: company.id } });
    await prisma.cashRegisterSession.delete({ where: { id: cashRegisterSession.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.cashRegister.delete({ where: { id: cashRegister.id } });
    await prisma.productVariant.delete({ where: { id: productVariant.id } });
    await prisma.product.delete({ where: { id: product.id } });
  });

  test('should process a paid sale correctly', async () => {
    const saleData = {
      cart: [
        {
          variantId: productVariant.id,
          productName: 'Test Product POS',
          quantity: 2,
          unitPrice: 10.0,
          discount: 0,
        },
      ],
      companyId: company.id,
      contactId: company.contacts[0].id,
      payments: [{ method: 'CASH', amount: 20.0 }],
      isCreditSale: false,
      cashRegisterSessionId: cashRegisterSession.id,
      userId: user.id,
    };

    const response = await fetch('http://localhost:3000/api/pos/sale', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(saleData),
    });

    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.success).toBe(true);

    // Verify invoice was created and paid
    const invoice = await prisma.invoice.findFirst({
        where: { order: { companyId: company.id }},
    });
    expect(invoice).not.toBeNull();
    expect(invoice?.status).toBe('PAID');
    expect(invoice?.total).toBe(20.0);

    // Verify payment was recorded
    const payment = await prisma.payment.findFirst({
        where: { invoiceId: invoice?.id }
    });
    expect(payment).not.toBeNull();
    expect(payment?.amount).toBe(20.0);
    expect(payment?.method).toBe('CASH');

    // Verify inventory was updated
    const updatedVariant = await prisma.productVariant.findUnique({ where: { id: productVariant.id }});
    expect(updatedVariant?.stock).toBe(98);
  });
});