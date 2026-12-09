// 테스트에서 쓰는 node: 모듈 함수만 선언한다. devDependencies를 typescript·vitest로 유지하려고
// @types/node를 넣지 않는다 (CLAUDE.md). 상위 폴더에 @types/node가 있는 PC에서는 그쪽이 잡혀
// 빠진 선언이 드러나지 않으므로, 새 node: 함수를 쓰면 여기에 더하고 CI(우분투)에서 typecheck를 확인한다.
declare module 'node:fs' {
  export function readFileSync(path: URL | string, encoding: 'utf8'): string;
  export function readFileSync(path: URL | string): Uint8Array;
}

declare module 'node:url' {
  export function fileURLToPath(url: URL | string): string;
}

declare module 'node:crypto' {
  interface Hash {
    update(data: Uint8Array | string): Hash;
    digest(encoding: 'hex'): string;
  }
  export function createHash(algorithm: string): Hash;
}
