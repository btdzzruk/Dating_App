import { compatibilityScore } from './compatibility.js';

const base = {
  myInterests: ['Cà phê', 'Du lịch'],
  theirInterests: ['Cà phê', 'Du lịch'],
  myIntent: 'serious',
  theirIntent: 'serious',
  distanceKm: 0,
  maxDistanceKm: 30,
};

describe('compatibilityScore', () => {
  it('cho điểm tối đa khi giống hệt nhau', () => {
    expect(compatibilityScore(base)).toBe(99);
  });

  it('cho điểm tối thiểu khi không có gì chung và ở xa', () => {
    expect(
      compatibilityScore({
        ...base,
        theirInterests: ['Yoga'],
        theirIntent: 'casual',
        distanceKm: 100,
      }),
    ).toBe(Math.round(40 + 0.3 * 0.2 * 59));
  });

  it('điểm giảm dần khi khoảng cách tăng', () => {
    const near = compatibilityScore({ ...base, distanceKm: 2 });
    const far = compatibilityScore({ ...base, distanceKm: 25 });
    expect(near).toBeGreaterThan(far);
  });

  it('xử lý trường hợp thiếu dữ liệu', () => {
    const score = compatibilityScore({
      ...base,
      myInterests: [],
      theirInterests: [],
      myIntent: null,
      distanceKm: null,
    });
    expect(score).toBeGreaterThanOrEqual(40);
    expect(score).toBeLessThanOrEqual(99);
  });
});
