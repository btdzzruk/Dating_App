import type { DatabaseService } from '../database/database.service.js';
import { isExpoPushToken, preview, PushService } from './push.service.js';

const msg = { title: 'Ngọc', body: 'chào', data: { type: 'like' as const } };

describe('PushService', () => {
  const setup = (tokens: string[]) => {
    const db = { query: vi.fn().mockResolvedValueOnce(tokens.map((token) => ({ token }))).mockResolvedValue([]) };
    return { db, push: new PushService(db as unknown as DatabaseService) };
  };
  const reply = (data: unknown[]) => vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ data }));

  afterEach(() => vi.restoreAllMocks());

  it('không có mã nào thì không gọi Expo', async () => {
    const { push } = setup([]);
    const f = reply([]);
    await push.send('u', msg);
    expect(f).not.toHaveBeenCalled();
  });

  it('gửi tới mọi thiết bị và xoá mã của máy đã gỡ app', async () => {
    const { push, db } = setup(['ExponentPushToken[a]', 'ExponentPushToken[b]']);
    const f = reply([{ status: 'ok', id: '1' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }]);
    await push.send('u', msg);
    const body = JSON.parse(f.mock.calls[0][1]!.body as string) as { to: string; title: string }[];
    expect(body.map((m) => m.to)).toEqual(['ExponentPushToken[a]', 'ExponentPushToken[b]']);
    expect(body[0].title).toBe('Ngọc');
    expect(db.query).toHaveBeenLastCalledWith(expect.stringContaining('DELETE'), [['ExponentPushToken[b]']]);
  });

  it('chia lô 100 tin mỗi request', async () => {
    const tokens = Array.from({ length: 150 }, (_, i) => `ExponentPushToken[${i}]`);
    const { push } = setup(tokens);
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_u, init) =>
      Response.json({ data: (JSON.parse(init!.body as string) as unknown[]).map(() => ({ status: 'ok' })) }),
    );
    await push.send('u', msg);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('Expo lỗi hay mất mạng thì không ném lỗi ra ngoài', async () => {
    const { push } = setup(['ExponentPushToken[a]']);
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('mất mạng'));
    await expect(push.send('u', msg)).resolves.toBeUndefined();
  });
});

describe('isExpoPushToken / preview', () => {
  it('chỉ nhận mã Expo', () => {
    expect(isExpoPushToken('ExponentPushToken[xxxx]')).toBe(true);
    expect(isExpoPushToken('ExpoPushToken[xxxx]')).toBe(true);
    expect(isExpoPushToken('abc')).toBe(false);
  });

  it('cắt ngắn tin dài và gộp xuống dòng', () => {
    expect(preview('a\n\nb')).toBe('a b');
    expect(preview('x'.repeat(150))).toHaveLength(100);
  });
});
