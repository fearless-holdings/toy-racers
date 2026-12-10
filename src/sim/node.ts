import initJolt from 'jolt-physics/wasm-compat';

let joltPromise: Promise<any> | null = null;

export function createNodeJolt(): Promise<any> {
  joltPromise ??= initJolt();
  return joltPromise;
}

export function wasmFreeMemory(Jolt: any): number {
  return Jolt.JoltInterface.prototype.sGetFreeMemory();
}
