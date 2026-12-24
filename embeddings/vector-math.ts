export function dot(a: number[], b: number[]): number {
  return a.reduce((sum, x, i) => sum + x * b[i]!, 0)
}

export function norm(a: number[]): number {
  return Math.sqrt(dot(a, a))
}

export function cosine(a: number[], b: number[]): number {
  return dot(a, b) / (norm(a) * norm(b))
}

export function l2Distance(a: number[], b: number[]): number {
  return norm(a.map((x, i) => x - b[i]!))
}

// 向きを変えずに、長さを 1 にする
export function normalize(a: number[]): number[] {
  const length = norm(a)
  return a.map((x) => x / length)
}
