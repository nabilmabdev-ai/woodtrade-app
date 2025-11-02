// tests/api/pos-sale-credit.test.ts

import { prisma } from '@/lib/prisma';
import { test, expect, describe, beforeAll, afterAll } from '@jest/globals';
import { Company, User, CashRegister, CashRegisterSession, ProductVariant, Product, Price, Inventory } from '@prisma/client';

describe('POS Sale API with Credit', () => {
  let company: Company & { contacts: { id: string }[] };
  let user: User;
  let cashRegister: CashRegister;
  let cashRegisterSession: CashRegisterSession;
  let productVariant: ProductVariant;
  let product: Product;
  let price: Price;
  let inventory: Inventory;

  beforeAll(async () => {
    // Create a test user
    user = await prisma.user.create({
      data: {
        email: `testuser-credit-${Date.now()}@example.com`,
        name: 'Test User Credit',
        role: 'ADMIN',
      },
    });

    // Create a test company
    company = await prisma.company.create({
      data: {
        name: 'Test Company for POS Sale Credit',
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
        name: `Test Register Credit ${Date.now()}`,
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
            sku: `TEST-SKU-POS-CREDIT-${Date.now()}`,
            name: 'Test Product POS Credit',
        }
    });

    productVariant = await prisma.productVariant.create({
        data: {
            productId: product.id,
            unit: 'piece',
            sku: `VAR-SKU-POS-CREDIT-${Date.now()}`,
            price: 15.00,
            stock: 50,
        }
    });
  });

  afterAll(async () => {
    // Clean up the test data in reverse order of creation to respect foreign key constraints
    const order = await prisma.customerOrder.findFirst({ where: { companyId: company.id }});
    if (order) {
        await prisma.orderLine.deleteMany({ where: { orderId: order.id }});
        await prisma.invoice.deleteMany({ where: { orderId: order.id }});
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

  test('should process a credit sale correctly', async () => {
    const saleData = {
      cart: [
        {
          variantId: productVariant.id,
          productName: 'Test Product POS Credit',
          quantity: 3,
          unitPrice: 15.0,
          discount: 0,
        },
      ],
      companyId: company.id,
      contactId: company.contacts[0].id,
      payments: [],
      isCreditSale: true,
      cashRegisterSessionId: cashRegisterSession.id,
      userId: user.id, // Ensure userId is passed
    };

    const response = await fetch('http://localhost:3000/api/pos/sale', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(saleData),
    });

    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.success).toBe(true);

    // Verify customer account balance
    const account = await prisma.customerAccount.findUnique({
      where: { companyId: company.id },
    });

    expect(account?.balance).toBe(45.0);

    // Verify transaction was recorded
    const transaction = await prisma.customerAccountTransaction.findFirst({
        where: {
            accountId: account?.id,
            type: 'SALE'
        }
    });

    expect(transaction?.amount).toBe(45.0);
  });
});