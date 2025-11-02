// tests/api/cash-register-movements.test.ts
import { POST } from '@/app/api/cash-registers/[id]/movements/route';
import { prisma } from '@/lib/prisma';
import { authorize } from '@/lib/authorize';
import { Role, CashRegisterType, CashMovementType, User } from '@prisma/client';
import { NextRequest } from 'next/server';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    cashRegister: {
      findUnique: jest.fn(),
    },
    cashMovement: {
      create: jest.fn(),
    },
  },
}));

jest.mock('@/lib/authorize', () => ({
  authorize: jest.fn(),
}));

describe('POST /api/cash-registers/[id]/movements', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should create a cash movement and return 201', async () => {
    const mockUser: User = { id: 'test-user-id', email: 'admin@test.com', name: 'Admin', role: Role.ADMIN, createdAt: new Date(), updatedAt: new Date() };
    (authorize as jest.Mock).mockResolvedValue(mockUser);

    const cashRegisterId = 'test-register-id';

    (prisma.cashMovement.create as jest.Mock).mockResolvedValue({});

    const request = new NextRequest(`http://localhost/api/cash-registers/${cashRegisterId}/movements`, {
      method: 'POST',
      body: JSON.stringify({
        amount: 100,
        type: 'IN',
        reason: 'Test movement',
      }),
    });

    // The context object should match the expected signature for route handlers
    const context = { params: { id: cashRegisterId } };

    const response = await POST(request, context);

    expect(response.status).toBe(201);
    expect(prisma.cashMovement.create).toHaveBeenCalledWith({
      data: {
        amount: 100,
        type: CashMovementType.PAY_IN,
        reason: 'Test movement',
        userId: mockUser.id,
        sessionId: undefined, // No session ID provided in this case
        cashRegisterId: cashRegisterId,
      },
    });
  });

  it('should create a movement linked to sessionId when sessionId is provided', async () => {
    const mockUser: User = { id: 'test-user-id', email: 'admin@test.com', name: 'Admin', role: Role.ADMIN, createdAt: new Date(), updatedAt: new Date() };
    (authorize as jest.Mock).mockResolvedValue(mockUser);

    const cashRegisterId = 'test-register-id';
    const sessionId = 'test-session-id';

    (prisma.cashMovement.create as jest.Mock).mockResolvedValue({});

    const request = new NextRequest(`http://localhost/api/cash-registers/${cashRegisterId}/movements`, {
      method: 'POST',
      body: JSON.stringify({
        amount: 100,
        type: 'IN',
        reason: 'Test movement',
        sessionId: sessionId,
      }),
    });

    const context = { params: { id: cashRegisterId } };

    const response = await POST(request, context);

    expect(response.status).toBe(201);
    // This is the corrected part: the assertion now includes the sessionId
    expect(prisma.cashMovement.create).toHaveBeenCalledWith({
      data: {
        amount: 100,
        type: CashMovementType.PAY_IN,
        reason: 'Test movement',
        userId: mockUser.id,
        sessionId: sessionId,
        cashRegisterId: undefined, // cashRegisterId should be undefined when sessionId is present
      },
    });
  });
});