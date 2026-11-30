// GoEat ZMA — bọc hàm mock thành hàm async tải module mock theo nhu cầu.
// Mỗi cổng API chỉ gọi loader trong nhánh `!live`; build `VITE_API_MODE=live`
// thay biến môi trường bằng hằng nên Rollup bỏ nhánh chết ➝ mock không lọt vào bundle live.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFn = (...args: any[]) => any;
type FnKeys<M> = { [P in keyof M]: M[P] extends AnyFn ? P : never }[keyof M];
type Fn<M, K extends keyof M> = M[K] extends AnyFn ? M[K] : never;

export function lazyMock<M>(load: () => Promise<M>) {
  return <K extends FnKeys<M>>(key: K) =>
    (...args: Parameters<Fn<M, K>>): Promise<Awaited<ReturnType<Fn<M, K>>>> =>
      load().then((m) => (m[key] as AnyFn)(...args));
}
