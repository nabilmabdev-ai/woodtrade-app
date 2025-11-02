// tests/api/customer-accounts.test.ts

import { GET, POST } from '@/app/api/billing/customer-accounts/route';
import { prisma } from '@/lib/prisma';
import { test, expect, describe, beforeAll, afterAll } from '@jest/globals';
import { NextRequest } from 'next/server';
import { authorize } from '@/lib/authorize';
import { Role, Company } from '@prisma/client'; // Import the Company type

jest.mock('@/lib/authorize', () => ({
  authorize: jest.fn(),
}));

describe('Customer Account API', () => {
  // Use the specific Company type instead of any
  let company: Company;

  beforeAll(async () => {
    // Mock the authorize function to allow all requests
    (authorize as jest.Mock).mockResolvedValue({ id: 'test-user-id', role: Role.ADMIN });
    // Create a test company
    company = await prisma.company.create({
      data: {
        name: 'Test Company for Account',
        contacts: {
          create: {
            firstName: 'Test',
            lastName: 'Contact',
          },
        },
      },
    });

    // Create a customer account for the test company
    await prisma.customerAccount.create({
      data: {
        companyId: company.id,
        balance: 100.0,
      },
    });
  });

  afterAll(async () => {
    // Clean up the test data
    const customerAccount = await prisma.customerAccount.findUnique({ where: { companyId: company.id } });
    if (customerAccount) {
      await prisma.customerAccountTransaction.deleteMany({ where: { accountId: customerAccount.id } });
      await prisma.customerAccount.delete({ where: { id: customerAccount.id } });
    }
    // Contacts are deleted cascade when company is deleted
    await prisma.company.delete({ where: { id: company.id } });
  });

  test('should fetch customer account details', async () => {
    const request = new NextRequest(`http://localhost/api/billing/customer-accounts?companyId=${company.id}`);
    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.balance).toBe(100.0);
    expect(data.companyId).toBe(company.id);
  });

  test('should create a new transaction and update the balance', async () => {
    const transactionData = {
      companyId: company.id,
      type: 'PAYMENT',
      amount: -50.0,
      notes: 'Test payment',
    };

    const request = new NextRequest('http://localhost/api/billing/customer-accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(transactionData),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.amount).toBe(-50.0);
    expect(data.type).toBe('PAYMENT');

    // Verify the balance is updated
    const accountRequest = new NextRequest(`http://localhost/api/billing/customer-accounts?companyId=${company.id}`);
    const accountResponse = await GET(accountRequest);
    const accountData = await accountResponse.json();

    expect(accountData.balance).toBe(50.0);
  });
});