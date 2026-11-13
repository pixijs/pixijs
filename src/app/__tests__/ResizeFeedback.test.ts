import { getApp } from '@test-utils';
import { ResizeController } from '~/app/ResizeController';

import type { Application } from '~/app';

function afterFrames(count: number): Promise<void>
{
    return new Promise<void>((resolve) =>
    {
        const step = (remaining: number): void =>
        {
            if (remaining <= 0)
            {
                resolve();

                return;
            }
            globalThis.requestAnimationFrame(() => step(remaining - 1));
        };

        step(count);
    });
}

/**
 * Builds a fixed-size app shell: a 50px header above a panel that takes the remaining space.
 * @param layout - `flex` for a `flex: 1` panel, `grid` for a `1fr` row
 * @param panelStyle - extra inline style for the panel
 */
function appShell(layout: 'flex' | 'grid', panelStyle = ''): { outer: HTMLDivElement; panel: HTMLDivElement }
{
    const outer = document.createElement('div');

    outer.style.cssText = layout === 'flex'
        ? 'display:flex;flex-direction:column;width:300px;height:300px'
        : 'display:grid;grid-template-rows:50px 1fr;width:300px;height:300px';
    outer.innerHTML = `<div style="height:50px;flex:none"></div><div style="${layout === 'flex' ? 'flex:1;' : ''}`
        + `${panelStyle}"></div>`;
    document.body.appendChild(outer);

    return { outer, panel: outer.lastElementChild as HTMLDivElement };
}

describe('resizeTo an element that holds the canvas', () =>
{
    let app: Application | null = null;
    let outer: HTMLDivElement | null = null;

    afterEach(() =>
    {
        app?.destroy();
        outer?.remove();
        app = null;
        outer = null;
    });

    it.each(['flex', 'grid'] as const)('keeps the primary canvas stable in a %s panel', async (layout) =>
    {
        const shell = appShell(layout);

        outer = shell.outer;
        app = await getApp({ resizeTo: shell.panel });
        shell.panel.appendChild(app.canvas);

        await afterFrames(10);

        expect(app.screen.width).toBe(300);
        expect(app.screen.height).toBe(250);
        expect(shell.panel.clientHeight).toBe(250);
    });

    it('sizes the primary canvas to the content box of a padded panel', async () =>
    {
        const shell = appShell('flex', 'padding:8px');

        outer = shell.outer;
        app = await getApp({ resizeTo: shell.panel });
        shell.panel.appendChild(app.canvas);

        await afterFrames(10);

        expect(app.screen.width).toBe(284);
        expect(app.screen.height).toBe(234);
        expect(shell.panel.clientHeight).toBe(250);
    });

    it('keeps an added view stable in a flex panel', async () =>
    {
        const shell = appShell('flex');
        const canvas = document.createElement('canvas');

        outer = shell.outer;
        shell.panel.appendChild(canvas);
        app = await getApp({ multiView: true });

        const view = app.addView({ canvas, resizeTo: shell.panel });

        await afterFrames(10);

        expect(view.canvasView.source.width).toBe(300);
        expect(view.canvasView.source.height).toBe(250);
        expect(shell.panel.clientHeight).toBe(250);
    });

    it.each(['flex', 'grid'] as const)('follows a %s panel that shrinks without a window resize', async (layout) =>
    {
        const shell = appShell(layout, 'min-width:0;min-height:0');

        outer = shell.outer;
        app = await getApp({ resizeTo: shell.panel });
        shell.panel.appendChild(app.canvas);

        await afterFrames(2);

        outer.style.height = '150px';

        await afterFrames(10);

        expect(app.screen.height).toBe(100);
        expect(shell.panel.clientHeight).toBe(100);
    });

    it('keeps a display the canvas already has inline', async () =>
    {
        const shell = appShell('flex');

        outer = shell.outer;
        app = await getApp();
        app.canvas.style.display = 'none';
        shell.panel.appendChild(app.canvas);
        app.resizeTo = shell.panel;

        expect(app.canvas.style.display).toBe('none');
    });
});

describe('ResizeController element measurement', () =>
{
    it.each([
        ['hidden', 'display:none;padding:8px', true],
        ['detached', 'padding:8px', false],
    ])('reports a %s padded element as 0x0', (_state, style, attached) =>
    {
        const doResize = jest.fn();
        const controller = new ResizeController(document.createElement('canvas'), doResize);
        const el = document.createElement('div');

        el.style.cssText = style;
        if (attached) document.body.appendChild(el);

        controller.resizeTo = el;

        expect(doResize).toHaveBeenCalledWith(0, 0);

        controller.destroy();
        el.remove();
    });
});
