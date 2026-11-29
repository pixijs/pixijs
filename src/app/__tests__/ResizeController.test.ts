import { cleanupAfterEach, getApp, trackForCleanup, waitFor } from '@test-utils';
import { ResizeController } from '~/app/ResizeController';

/**
 * Resolves after the given number of animation frames, long enough for a ResizeObserver report and the
 * resize it queues to land
 * @param count - how many frames to wait
 */
async function frames(count: number): Promise<void>
{
    for (let i = 0; i < count; i++)
    {
        await new Promise<void>((resolve) => globalThis.requestAnimationFrame(() => resolve()));
    }
}

describe('ResizeController', () =>
{
    const controllers: ResizeController[] = [];

    cleanupAfterEach();

    afterEach(() =>
    {
        controllers.forEach((controller) => controller.destroy());
        controllers.length = 0;
    });

    function setup(): { controller: ResizeController; doResize: jest.Mock }
    {
        const doResize = jest.fn();
        const controller = new ResizeController(document.createElement('canvas'), doResize);

        controllers.push(controller);

        return { controller, doResize };
    }

    function box(width = 200, height = 150): HTMLDivElement
    {
        const element = trackForCleanup(document.createElement('div'));

        element.style.cssText = `position: absolute; width: ${width}px; height: ${height}px;`;
        document.body.appendChild(element);

        return element;
    }

    /**
     * Follows an element and waits out the size report a ResizeObserver makes when it starts observing, so
     * only later changes can resize
     * @param controller - the controller to point at the element
     * @param doResize - the controller's resize callback
     * @param element - the element to follow
     */
    async function follow(controller: ResizeController, doResize: jest.Mock, element: HTMLElement): Promise<void>
    {
        controller.resizeTo = element;
        await waitFor(() => doResize.mock.calls.length === 2);
        doResize.mockClear();
    }

    it('resizes straight away to an element it is given', () =>
    {
        const { controller, doResize } = setup();
        const element = box(100, 80);

        controller.resizeTo = element;

        expect(controller.resizeTo).toBe(element);
        expect(doResize).toHaveBeenCalledTimes(1);
        expect(doResize).toHaveBeenCalledWith(100, 80);
    });

    it('runs queued resizes once per animation frame', async () =>
    {
        const { controller, doResize } = setup();

        controller.resizeTo = box(320, 240);
        doResize.mockClear();

        controller.queueResize();
        controller.queueResize();
        controller.queueResize();

        await frames(1);

        expect(doResize).toHaveBeenCalledTimes(1);
        expect(doResize).toHaveBeenLastCalledWith(320, 240);
    });

    it('follows an element that changes size without a window resize', async () =>
    {
        const { controller, doResize } = setup();
        const element = box(200, 150);

        await follow(controller, doResize, element);

        element.style.width = '480px';
        element.style.height = '360px';

        await waitFor(() => doResize.mock.calls.length > 0);

        expect(doResize).toHaveBeenLastCalledWith(480, 360);
    });

    it('follows the window', async () =>
    {
        const { controller, doResize } = setup();

        controller.resizeTo = globalThis.window;

        expect(doResize).toHaveBeenCalledWith(globalThis.innerWidth, globalThis.innerHeight);

        doResize.mockClear();
        globalThis.dispatchEvent(new Event('resize'));

        await waitFor(() => doResize.mock.calls.length > 0);

        expect(doResize).toHaveBeenCalledTimes(1);
    });

    it('stops following an element for the window when switched to it', async () =>
    {
        const { controller, doResize } = setup();
        const element = box();

        await follow(controller, doResize, element);

        controller.resizeTo = globalThis.window;

        expect(doResize).toHaveBeenCalledWith(globalThis.innerWidth, globalThis.innerHeight);

        doResize.mockClear();
        element.style.width = '300px';
        await frames(3);

        expect(doResize).not.toHaveBeenCalled();

        globalThis.dispatchEvent(new Event('resize'));
        await waitFor(() => doResize.mock.calls.length > 0);

        expect(doResize).toHaveBeenCalledWith(globalThis.innerWidth, globalThis.innerHeight);
    });

    it('stops resizing when set to null', async () =>
    {
        const { controller, doResize } = setup();
        const element = box();

        await follow(controller, doResize, element);

        controller.resizeTo = null;

        expect(controller.resizeTo).toBeNull();

        element.style.width = '300px';
        globalThis.dispatchEvent(new Event('resize'));
        controller.queueResize();
        controller.resizeNow();
        await frames(3);

        expect(doResize).not.toHaveBeenCalled();
    });

    it('drops a queued resize and stops following on destroy', async () =>
    {
        const { controller, doResize } = setup();
        const element = box();

        await follow(controller, doResize, element);

        controller.queueResize();
        controller.destroy();
        element.style.width = '300px';
        await frames(3);

        expect(doResize).not.toHaveBeenCalled();
        expect(controller.resizeTo).toBeNull();
    });

    it.each([
        ['hidden', 'display:none;padding:8px', true],
        ['detached', 'padding:8px', false],
    ])('reports a %s padded element as 0x0', (_state, style, attached) =>
    {
        const { controller, doResize } = setup();
        const element = trackForCleanup(document.createElement('div'));

        element.style.cssText = style;
        if (attached) document.body.appendChild(element);

        controller.resizeTo = element;

        expect(doResize).toHaveBeenCalledWith(0, 0);
    });
});

// Measuring the panel forces a synchronous layout, so resizing three times in a row shows a feedback loop
// (a canvas that props its panel open) as growth on the second resize without waiting for frames.
describe('resizeTo an element that holds the canvas', () =>
{
    cleanupAfterEach();

    /**
     * Builds a fixed-size app shell: a 50px header above a panel that takes the remaining space
     * @param layout - `flex` for a `flex: 1` panel, `grid` for a `1fr` row
     * @param panelStyle - extra inline style for the panel
     */
    function appShell(layout: 'flex' | 'grid', panelStyle = ''): { outer: HTMLDivElement; panel: HTMLDivElement }
    {
        const outer = trackForCleanup(document.createElement('div'));

        outer.style.cssText = layout === 'flex'
            ? 'display:flex;flex-direction:column;width:300px;height:300px'
            : 'display:grid;grid-template-rows:50px 1fr;width:300px;height:300px';
        outer.innerHTML = `<div style="height:50px;flex:none"></div><div style="${layout === 'flex' ? 'flex:1;' : ''}`
            + `${panelStyle}"></div>`;
        document.body.appendChild(outer);

        return { outer, panel: outer.lastElementChild as HTMLDivElement };
    }

    it.each(['flex', 'grid'] as const)('keeps the main canvas stable in a %s panel', async (layout) =>
    {
        const { panel } = appShell(layout);
        const app = trackForCleanup(await getApp({ resizeTo: panel }));

        panel.appendChild(app.canvas);

        for (let i = 0; i < 3; i++)
        {
            app.resize();

            expect(app.screen.width).toBe(300);
            expect(app.screen.height).toBe(250);
            expect(panel.clientHeight).toBe(250);
        }
    });

    it('sizes the main canvas to the content box of a padded panel', async () =>
    {
        const { panel } = appShell('flex', 'padding:8px');
        const app = trackForCleanup(await getApp({ resizeTo: panel }));

        panel.appendChild(app.canvas);

        for (let i = 0; i < 3; i++)
        {
            app.resize();

            expect(app.screen.width).toBe(284);
            expect(app.screen.height).toBe(234);
            expect(panel.clientHeight).toBe(250);
        }
    });

    it('keeps an added view stable in a flex panel', async () =>
    {
        const { panel } = appShell('flex');
        const canvas = document.createElement('canvas');

        panel.appendChild(canvas);

        const app = trackForCleanup(await getApp({ multiView: true }));
        const view = app.addView({ canvas, resizeTo: panel });

        for (let i = 0; i < 3; i++)
        {
            // setting the target resizes straight away, the same as a resize the observer queues
            view.resizeTo = panel;

            expect(view.screen.width).toBe(300);
            expect(view.screen.height).toBe(250);
            expect(panel.clientHeight).toBe(250);
        }
    });

    it.each(['flex', 'grid'] as const)('follows a %s panel that shrinks without a window resize', async (layout) =>
    {
        const { outer, panel } = appShell(layout, 'min-width:0;min-height:0');
        const app = trackForCleanup(await getApp({ resizeTo: panel }));

        panel.appendChild(app.canvas);

        // only the ResizeObserver can see this: the window keeps its size
        outer.style.height = '150px';

        await waitFor(() => app.screen.height === 100);

        expect(panel.clientHeight).toBe(100);
    });

    it('keeps a display the canvas already has inline', async () =>
    {
        const { panel } = appShell('flex');
        const app = trackForCleanup(await getApp());

        app.canvas.style.display = 'none';
        panel.appendChild(app.canvas);
        app.resizeTo = panel;

        expect(app.canvas.style.display).toBe('none');
    });
});
