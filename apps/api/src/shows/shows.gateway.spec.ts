import { ShowsGateway } from './shows.gateway';

describe('ShowsGateway (Socket.IO Security & Rate Limiting)', () => {
  const mockRedis = {
    buildLockValue: jest.fn((u: string, t: string) => `${u}:${t}`),
    releaseSeatLocks: jest.fn().mockResolvedValue(1),
  };
  const mockPrisma = {
    user: { findUnique: jest.fn() },
    show: { findUnique: jest.fn() },
    booking: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const mockJwt = { verifyAsync: jest.fn() };
  const mockConfig = { get: jest.fn(() => 'test-secret') };

  let gateway: ShowsGateway;

  beforeEach(() => {
    jest.clearAllMocks();
    gateway = new ShowsGateway(
      mockRedis as never,
      mockPrisma as never,
      mockJwt as never,
      mockConfig as never,
    );
  });

  it('rejects unauthenticated handshakes and authenticates valid JWT cookies', async () => {
    let middleware: (socket: Record<string, unknown>, next: (err?: Error) => void) => Promise<void> =
      async () => undefined;
    gateway.afterInit({
      use: (fn: typeof middleware) => {
        middleware = fn;
      },
    } as never);

    // Missing token -> Unauthorized
    const nextNoAuth = jest.fn();
    await middleware({ handshake: { headers: {}, auth: {} }, data: {} }, nextNoAuth);
    expect(nextNoAuth).toHaveBeenCalledWith(expect.any(Error));

    // Valid cookie token -> attaches user and calls next()
    mockJwt.verifyAsync.mockResolvedValueOnce({ sub: 'u-1' });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'u-1',
      email: 'u@test.com',
      role: 'USER',
      isActive: true,
    });
    const socket = {
      handshake: { headers: { cookie: 'access_token=jwt_ok' }, auth: {} },
      data: {} as Record<string, unknown>,
    };
    const nextOk = jest.fn();
    await middleware(socket, nextOk);
    expect(nextOk).toHaveBeenCalledWith();
    expect(socket.data.user).toEqual({
      id: 'u-1',
      email: 'u@test.com',
      role: 'USER',
    });
  });

  it('validates show existence on join:show and enforces event rate limit', async () => {
    const client = {
      id: 'sock-1',
      data: { user: { id: 'u-1', email: 'u@test.com', role: 'USER' } },
      rooms: new Set(['sock-1']),
      join: jest.fn().mockResolvedValue(undefined),
    };

    mockPrisma.show.findUnique.mockResolvedValueOnce(null);
    const badRes = await gateway.handleJoinShow(client as never, {
      showId: 'missing-show',
    });
    expect(badRes).toEqual({ error: 'Show not found or inactive' });
    expect(client.join).not.toHaveBeenCalled();

    mockPrisma.show.findUnique.mockResolvedValueOnce({
      id: 'show-1',
      isActive: true,
      screen: { theatre: { isApproved: true, isActive: true } },
    });
    const okRes = await gateway.handleJoinShow(client as never, { showId: 'show-1' });
    expect(okRes).toEqual({ joined: 'show:show-1' });
    expect(client.join).toHaveBeenCalledWith('show:show-1');

    // Flood 26 hold events -> triggers rate limit
    client.rooms.add('show:show-1');
    let rateLimited = false;
    for (let i = 0; i < 26; i++) {
      const res = gateway.handleSeatsHold(client as never, {
        showId: 'show-1',
        seatIds: ['seat-1'],
      });
      if ('error' in res && res.error === 'Rate limit exceeded') {
        rateLimited = true;
        break;
      }
    }
    expect(rateLimited).toBe(true);
  });
});