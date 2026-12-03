import type * as RiveCanvas from '@rive-app/canvas';

export type RiveRuntime = typeof RiveCanvas;

/**
 * angular.json copies both builds of the runtime's WASM here, so it never
 * comes from the unpkg or jsdelivr CDNs the runtime uses by default.
 */
const WASM_URL = '/rive/rive.wasm';
const WASM_FALLBACK_URL = '/rive/rive_fallback.wasm';

let runtime: Promise<RiveRuntime> | null = null;

/**
 * The runtime is a large CommonJS bundle, so it loads the first time Kit is
 * animated instead of with the app. A failed load can be tried again.
 */
export function loadRiveRuntime(): Promise<RiveRuntime> {
  runtime ??= import('@rive-app/canvas')
    .then((module) => {
      const rive = 'Rive' in module ? module : (module as unknown as { default: RiveRuntime }).default;
      rive.RuntimeLoader.setWasmUrl(WASM_URL);
      rive.RuntimeLoader.setWasmFallbackUrl(WASM_FALLBACK_URL);
      // Kit times its beats by state changes until kit.riv exposes a data-bound
      // "busy" flag; the version is pinned, so the warning has no news for us.
      rive.Rive.suppressDeprecationWarnings = [...rive.Rive.suppressDeprecationWarnings, 'state-change-events'];
      return rive;
    })
    .catch((error: unknown) => {
      runtime = null;
      throw error;
    });
  return runtime;
}
