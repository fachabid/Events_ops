import { describe, it, expect, vi } from 'vitest';
import { EventStreamService } from '../../src/services/event-stream.js';
import { EventEmitter } from 'node:events';

describe('EventStreamService', () => {
  it('enregistre et désenregistre proprement un client SSE', () => {
    const mockRes = Object.assign(new EventEmitter(), {
      write: vi.fn(),
      end: vi.fn(),
    }) as any;

    const initialCount = EventStreamService.clientCount;
    EventStreamService.addClient(mockRes);

    expect(EventStreamService.clientCount).toBe(initialCount + 1);
    expect(mockRes.write).toHaveBeenCalledWith(
      expect.stringContaining('event: connected')
    );

    // Simulation de déconnexion cliente
    mockRes.emit('close');
    expect(EventStreamService.clientCount).toBe(initialCount);
  });

  it('diffuse un événement formaté SSE à tous les clients connectés', () => {
    const client1 = Object.assign(new EventEmitter(), {
      write: vi.fn(),
      end: vi.fn(),
    }) as any;

    const client2 = Object.assign(new EventEmitter(), {
      write: vi.fn(),
      end: vi.fn(),
    }) as any;

    EventStreamService.addClient(client1);
    EventStreamService.addClient(client2);

    const testData = { eventId: 'evt_123', status: 200, latencyMs: 34 };
    EventStreamService.broadcast('attempt', testData);

    expect(client1.write).toHaveBeenCalledWith(
      expect.stringContaining('event: attempt\ndata: {"eventId":"evt_123","status":200,"latencyMs":34}\n\n')
    );
    expect(client2.write).toHaveBeenCalledWith(
      expect.stringContaining('event: attempt\ndata: {"eventId":"evt_123","status":200,"latencyMs":34}\n\n')
    );

    EventStreamService.removeClient(client1);
    EventStreamService.removeClient(client2);
  });
});
