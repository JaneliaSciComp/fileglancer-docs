import { expect, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';

/** Screenshots land here, mirroring the layout of src/assets. */
export const OUT_DIR = join(import.meta.dirname, 'out');

const RED = '#ff1a1a';

/** Opens the app, signing in with FG_PASSWORD if the login form shows. */
export async function openApp(page: Page): Promise<void> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const password = page.getByRole('textbox', { name: 'Password' });
  // The browse toolbar shows whether or not the zones sidebar is open.
  const app = page.getByRole('link', { name: 'Go to home folder' });
  await expect(password.or(app).first()).toBeVisible();
  if (await password.isVisible()) {
    const secret = process.env.FG_PASSWORD;
    if (!secret) {
      throw new Error(
        'Fileglancer asked for a password. Set FG_PASSWORD and run again.'
      );
    }
    await password.fill(secret);
    await page.getByRole('button', { name: 'Log In' }).click();
    await expect(app).toBeVisible();
  }
}

type ShootOptions = {
  /** Crop to the top of the page, down to this many pixels. */
  readonly height?: number;
};

/**
 * Takes the light and dark versions of one docs image. `name` is the path
 * under src/assets with `{theme}` where "light" or "dark" goes, for example
 * `base-images/views-page-{theme}.png`.
 */
export async function shoot(
  page: Page,
  name: string,
  { height }: ShootOptions = {}
): Promise<void> {
  const width = page.viewportSize()?.width ?? 1100;
  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate(t => {
      localStorage.setItem('theme', t);
      document.documentElement.classList.toggle('dark', t === 'dark');
    }, theme);
    await page.waitForTimeout(300);
    await page.screenshot({
      path: join(OUT_DIR, name.replace('{theme}', theme)),
      animations: 'disabled',
      ...(height && { clip: { x: 0, y: 0, width, height } })
    });
  }
}

/**
 * Pushes the app down to leave a blank band of `px` pixels at the top, for
 * labels that would otherwise cover the page. Grows the viewport by the same
 * amount, so the app keeps its size. Call it before `annotate`.
 */
export async function band(page: Page, px: number): Promise<void> {
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width, height: height + px });
  await page.addStyleTag({
    content: `
      html { background: #f3f3f3 !important; }
      html.dark { background: #1f2937 !important; }
      body {
        transform: translateY(${px}px);
        height: ${height}px !important;
        min-height: 0 !important;
      }`
  });
}

export type Note = {
  readonly target: Locator;
  /** Draws a red box around the target. */
  readonly box?: boolean;
  /** Text for an arrow that points at the target. Use \n for line breaks. */
  readonly label?: string;
  /** Where the arrow starts, in pixels from the target's centre. */
  readonly from?: { readonly x: number; readonly y: number };
  /**
   * How far from the target's centre the arrow stops, in pixels. Defaults to
   * the target's edge. Set it for icons packed side by side, where an arrow
   * that stops at the edge lands between two of them.
   */
  readonly tip?: number;
};

/**
 * Draws red boxes, arrows and labels over the page. The marks are positioned
 * from each target's bounding box, so they follow the layout. Replaces any
 * marks already drawn.
 */
export async function annotate(page: Page, notes: Note[]): Promise<void> {
  const items = [];
  for (const { target, box, label, from, tip } of notes) {
    const rect = await target.boundingBox();
    if (!rect) {
      throw new Error(`Nothing to annotate: ${target} is not visible`);
    }
    items.push({ rect, box, label, from, tip });
  }
  await page.evaluate(
    ({ items, red }) => {
      const NS = 'http://www.w3.org/2000/svg';
      const el = (tag: string, attrs: Record<string, string | number>) => {
        const node = document.createElementNS(NS, tag);
        for (const [k, v] of Object.entries(attrs)) {
          node.setAttribute(k, String(v));
        }
        return node;
      };
      document.getElementById('docs-annotations')?.remove();
      const svg = el('svg', {
        id: 'docs-annotations',
        style:
          'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none'
      });
      const marker = el('marker', {
        id: 'docs-arrowhead',
        markerWidth: 5,
        markerHeight: 5,
        refX: 4,
        refY: 2.5,
        orient: 'auto'
      });
      marker.append(el('path', { d: 'M0,0 L5,2.5 L0,5 z', fill: red }));
      const defs = el('defs', {});
      defs.append(marker);
      // The white outline helps on light pages but blurs the text on dark ones.
      const style = el('style', {});
      style.textContent = 'html.dark #docs-annotations text { stroke: none; }';
      defs.append(style);
      svg.append(defs);

      for (const { rect, box, label, from, tip } of items) {
        const pad = 4;
        const cx = rect.x + rect.width / 2;
        const cy = rect.y + rect.height / 2;
        if (box) {
          svg.append(
            el('rect', {
              x: rect.x - pad,
              y: rect.y - pad,
              width: rect.width + 2 * pad,
              height: rect.height + 2 * pad,
              fill: 'none',
              stroke: red,
              'stroke-width': 3
            })
          );
        }
        if (!label || !from) {
          continue;
        }
        // The arrow stops at the edge of the target, not its centre.
        const len = Math.hypot(from.x, from.y);
        const ux = from.x / len;
        const uy = from.y / len;
        const reach =
          tip ??
          Math.min(
            (rect.width / 2 + pad) / Math.abs(ux || 1e-9),
            (rect.height / 2 + pad) / Math.abs(uy || 1e-9)
          ) + 4;
        svg.append(
          el('line', {
            x1: cx + from.x,
            y1: cy + from.y,
            x2: cx + ux * reach,
            y2: cy + uy * reach,
            stroke: red,
            'stroke-width': 4,
            'marker-end': 'url(#docs-arrowhead)'
          })
        );
        const lines = label.split('\n');
        const size = 18;
        const lineHeight = size * 1.25;
        // The text sits beyond the arrow's start, away from the target.
        const top =
          from.y < 0
            ? cy + from.y - 8 - (lines.length - 1) * lineHeight
            : cy + from.y + size + 4;
        const text = el('text', {
          'text-anchor': 'middle',
          'font-family': 'Helvetica, Arial, sans-serif',
          'font-size': size,
          'font-weight': 700,
          fill: red,
          stroke: 'white',
          'stroke-width': 4,
          'paint-order': 'stroke',
          'stroke-linejoin': 'round'
        });
        lines.forEach((line, i) => {
          const span = el('tspan', {
            x: cx + from.x,
            y: top + i * lineHeight
          });
          span.textContent = line;
          text.append(span);
        });
        svg.append(text);
      }
      // Outside <body>, so that `band` doesn't shift the marks.
      document.documentElement.append(svg);
    },
    { items, red: RED }
  );
}
