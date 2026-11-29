import type { DatabaseService } from '../database/database.service.js';
import { PresenceService, type PresenceChange } from './presence.service.js';

describe('PresenceService', () => {
  const setup = () => {
    const db = {
      one: vi.fn(async () => {
        await new Promise((r) => setTimeout(r, 5)); // database chậm
        return { last_active: 'now' };
      }),
      query: vi.fn().mockResolvedValue([]),
    };
    const changes: PresenceChange[] = [];
    const presence = new PresenceService(db as unknown as DatabaseService);
    return { db, changes, presence, onChange: (p: PresenceChange) => void changes.push(p) };
  };

  it('chỉ offline khi thiết bị cuối cùng ngắt', async () => {
    const { presence, changes, onChange } = setup();
    await presence.add('u', 's1', onChange);
    await presence.add('u', 's2', onChange);
    await presence.remove('u', 's1', onChange);
    expect(changes.map((c) => c.online)).toEqual([true]);
    await presence.remove('u', 's2', onChange);
    expect(changes.map((c) => c.online)).toEqual([true, false]);
  });

  it('ngắt rồi nối lại thật nhanh thì kết quả cuối vẫn là online', async () => {
    const { presence, changes, onChange } = setup();
    await presence.add('u', 's1', onChange);
    await Promise.all([presence.remove('u', 's1', onChange), presence.add('u', 's2', onChange)]);
    expect(changes.at(-1)?.online).toBe(true);
  });

  it('database lỗi thì không làm sập server', async () => {
    const { presence, db, changes, onChange } = setup();
    db.one.mockRejectedValueOnce(new Error('mất kết nối'));
    await expect(presence.add('u', 's1', onChange)).resolves.toBeUndefined();
    expect(changes).toEqual([]);
  });

  it('không có ai online thì heartbeat không gọi database', async () => {
    const { presence, db, onChange } = setup();
    await presence.heartbeat();
    expect(db.query).not.toHaveBeenCalled();
    await presence.add('u', 's1', onChange);
    await presence.heartbeat();
    expect(db.query).toHaveBeenCalledWith(expect.any(String), [['u']]);
  });
});
