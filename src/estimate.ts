import type { Editor } from 'grapesjs';
import { sumEntries, type Measurement } from './core';

/** The editor's estimate of the page being edited. */
export interface PageEstimate extends Measurement {
  /** HTML + CSS + JS of the page as the editor exports them. */
  document: number;
  /** Images, fonts, styles and scripts the canvas has loaded for the page. */
  resources: number;
  /** `document` is the gzip size (what a server usually sends); raw bytes when the browser cannot compress. */
  gzip: boolean;
}

/** Bytes of a text over the wire: gzip when the browser has CompressionStream. */
export async function wireSize(text: string): Promise<{ bytes: number; gzip: boolean }> {
  const raw = new TextEncoder().encode(text || '');
  if (!raw.length) return { bytes: 0, gzip: false };
  try {
    const CS = (globalThis as any).CompressionStream;
    if (CS && typeof Blob !== 'undefined' && typeof Response !== 'undefined') {
      const stream = (new Blob([raw]) as any).stream().pipeThrough(new CS('gzip'));
      const buf = await new Response(stream).arrayBuffer();
      if (buf.byteLength) return { bytes: buf.byteLength, gzip: true };
    }
  } catch {
    /* fall through to the raw size */
  }
  return { bytes: raw.length, gzip: false };
}

/** Media whose entry stays in the timings after the element is deleted. */
const MEDIA_INITIATORS = /^(img|image|video|audio|input|track)$/;
/** Requests of the editor itself, not of the page. */
const SKIP_INITIATORS = /^(fetch|xmlhttprequest|beacon|navigation|early-hints)$/;

function absolute(url: string | null | undefined, doc: Document): string {
  if (!url) return '';
  try {
    return new URL(url, doc.baseURI).href;
  } catch {
    return '';
  }
}

/** URLs of the media the page uses now. */
export function mediaInUse(doc: Document): Set<string> {
  const out = new Set<string>();
  const add = (u: string | null | undefined) => {
    const a = absolute(u, doc);
    if (a) out.add(a);
  };
  doc.querySelectorAll('img, source, video, audio, track, input[type="image"]').forEach((el) => {
    const e = el as HTMLImageElement & HTMLVideoElement;
    add(e.currentSrc);
    add(el.getAttribute('src'));
    add(el.getAttribute('poster'));
    (el.getAttribute('srcset') || '')
      .split(',')
      .map((s) => s.trim().split(/\s+/)[0])
      .forEach(add);
  });
  return out;
}

/** What the canvas frame has loaded for the page, without deleted media and the editor's own requests. */
export function frameResources(win: Window | null | undefined, doc: Document | null | undefined): Measurement {
  let entries: any[] = [];
  try {
    entries = (win?.performance.getEntriesByType('resource') as any[]) || [];
  } catch {
    entries = [];
  }
  const used = doc ? mediaInUse(doc) : null;
  const kept = entries.filter((e) => {
    const type = String(e.initiatorType || '');
    if (SKIP_INITIATORS.test(type)) return false;
    if (used && MEDIA_INITIATORS.test(type)) return used.has(String(e.name));
    return true;
  });
  return sumEntries(kept, 'weight');
}

/**
 * Weight of the page in the editor: its exported code (gzip) plus the
 * resources the canvas loaded for it. An estimate — the published page
 * measures itself.
 */
export async function estimatePage(editor: Editor): Promise<PageEstimate> {
  let code = '';
  try {
    const html = editor.getHtml() || '';
    const js = editor.getJs() || '';
    // With `jsInHtml` (the default) the HTML already carries the scripts.
    code = html + (editor.getCss() || '') + (js && html.indexOf(js) >= 0 ? '' : js);
  } catch {
    code = '';
  }
  const size = await wireSize(code);
  let res: Measurement = { bytes: 0, requests: 0, unmeasured: 0 };
  try {
    res = frameResources(editor.Canvas.getWindow(), editor.Canvas.getDocument());
  } catch {
    /* no canvas yet */
  }
  return {
    bytes: size.bytes + res.bytes,
    requests: 1 + res.requests,
    unmeasured: res.unmeasured,
    document: size.bytes,
    resources: res.bytes,
    gzip: size.gzip,
  };
}
