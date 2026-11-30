import { TestLogins } from './test-logins.js';

const A = '0911111111';
const B = '0922222222';
const MIN = 60_000;

describe('Đăng nhập bằng mã riêng', () => {
  it('chỉ nhận đúng số và đúng mã của số đó, không nhận 123456', () => {
    const t = new TestLogins(`${A}:482913, ${B}:775310`);
    expect(t.verify(A, '482913')).toBe('ok');
    expect(t.verify(A, '775310')).toBe('wrong');
    expect(t.verify(B, '123456')).toBe('wrong');
    expect(t.verify('0933333333', '482913')).toBe('wrong');
  });

  it('sai 5 lần thì khoá 15 phút kể cả khi nhập đúng, không ảnh hưởng số khác', () => {
    const t = new TestLogins(`${A}:482913,${B}:775310`);
    for (let i = 0; i < 5; i++) expect(t.verify(A, '000001', 0)).toBe('wrong');
    expect(t.verify(A, '482913', 14 * MIN)).toBe('blocked');
    expect(t.verify(B, '775310', 14 * MIN)).toBe('ok');
    expect(t.verify(A, '482913', 15 * MIN)).toBe('ok');
  });

  it('hết khoá rồi sai tiếp 5 lần thì khoá lại; nhập đúng thì đếm lại từ đầu', () => {
    const t = new TestLogins(`${A}:482913`);
    for (let i = 0; i < 5; i++) t.verify(A, '000001', 0);
    for (let i = 0; i < 4; i++) expect(t.verify(A, '000001', 16 * MIN)).toBe('wrong');
    expect(t.verify(A, '482913', 16 * MIN)).toBe('ok');
    for (let i = 0; i < 5; i++) expect(t.verify(A, '000001', 17 * MIN)).toBe('wrong');
    expect(t.verify(A, '482913', 17 * MIN)).toBe('blocked');
  });

  it.each(['abc', `${A}:123456`, `${A}:111111`, `${A}:48291`, `${A}:482913,`, `${A}:482913,${A}:775310`])(
    'cấu hình sai thì báo lỗi: %s',
    (config) => {
      expect(() => new TestLogins(config)).toThrow('TEST_LOGINS');
    },
  );
});
