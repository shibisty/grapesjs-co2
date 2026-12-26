import grapesjs, { type Editor } from 'grapesjs';
import plugin, { type Co2Options } from '../../src/index';

export function createEditor(options: Co2Options = {}, config: Record<string, unknown> = {}): Editor {
  return grapesjs.init({
    headless: true,
    storageManager: false,
    plugins: [plugin],
    pluginsOpts: { [plugin as unknown as string]: options },
    ...config,
  } as any);
}

/** Destroys an editor without GrapesJS's delayed handlers firing on a dead model. */
export async function destroyEditor(editor: Editor): Promise<void> {
  try {
    editor.select([] as any);
  } catch {
    /* headless */
  }
  await new Promise((r) => setTimeout(r, 30));
  editor.destroy();
}

export const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
