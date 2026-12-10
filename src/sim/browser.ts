import initJolt from 'jolt-physics/wasm';

let joltPromise: Promise<any> | null = null;

export function createBrowserJolt(): Promise<any> {
  joltPromise ??= initJolt({ locateFile: () => '/jolt-physics.wasm.wasm' } as any);
  return joltPromise;
}
