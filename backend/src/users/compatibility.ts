export interface CompatInput {
  myInterests: string[];
  theirInterests: string[];
  myIntent: string | null;
  theirIntent: string | null;
  distanceKm: number | null;
  maxDistanceKm: number;
}

/**
 * Điểm "% đồng điệu" hiển thị trên thẻ Khám phá.
 * 50% sở thích chung (Jaccard) + 30% cùng mục đích + 20% khoảng cách gần.
 * Kết quả nằm trong khoảng 40–99 để luôn mang tính khích lệ.
 */
export function compatibilityScore(input: CompatInput): number {
  const mine = new Set(input.myInterests);
  const theirs = new Set(input.theirInterests);
  const union = new Set([...mine, ...theirs]).size;
  const shared = [...mine].filter((i) => theirs.has(i)).length;
  const interestScore = union === 0 ? 0.5 : shared / union;

  let intentScore = 0.5;
  if (input.myIntent && input.theirIntent) {
    if (input.myIntent === input.theirIntent) intentScore = 1;
    else if (input.myIntent === 'unsure' || input.theirIntent === 'unsure') intentScore = 0.6;
    else intentScore = 0.2;
  }

  const distanceScore =
    input.distanceKm == null
      ? 0.5
      : Math.max(0, 1 - input.distanceKm / Math.max(1, input.maxDistanceKm));

  const raw = 0.5 * interestScore + 0.3 * intentScore + 0.2 * distanceScore;
  return Math.round(40 + raw * 59);
}
