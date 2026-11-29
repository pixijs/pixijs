import {
    cleanupAfterEach,
    createCanvas,
    getApp,
    itLocalOnly,
    pointerEvent,
    readPixel,
    setupMultiViewApp,
    trackForCleanup,
    waitFor,
} from '@test-utils';
import { hasCachedCanvasTexture } from '~/rendering';
import { Container, Graphics } from '~/scene';

import type { ApplicationOptions } from '../Application';

const red = [255, 0, 0, 255];
const green = [0, 255, 0, 255];
const blue = [0, 0, 255, 255];

const backends: [string, Partial<ApplicationOptions>, typeof it][] = [
    ['WebGL', {}, it],
    ['WebGPU', { preference: 'webgpu' }, itLocalOnly],
];

describe('RenderView', () =>
{
    cleanupAfterEach();

    it('registers an added view\'s canvas with the renderer', async () =>
    {
        const { app, canvases, views } = await setupMultiViewApp();
        const [, view] = views;

        expect(app.renderer.views).toContain(view.canvasView);
        expect(view.canvasView.canvas).toBe(canvases[1]);
        expect(view.canvasView.isMain).toBe(false);
    });

    it('backs the main view with the renderer\'s main view and screen', async () =>
    {
        const { app } = await setupMultiViewApp();

        expect(app.mainView.canvasView).toBe(app.renderer.views[0]);

        for (const view of app.views)
        {
            expect(view.canvasView.source.resource).toBe(view.canvas);
        }

        // held as `stage.hitArea = app.screen`, so the main view keeps the renderer's instance
        expect(app.mainView.screen).toBe(app.renderer.screen);
    });

    describe('size', () =>
    {
        it('resizes an added view\'s canvas and screen without touching the renderer', async () =>
        {
            const { app, canvases, views } = await setupMultiViewApp();
            const [, canvas] = canvases;
            const [, view] = views;
            // held like `view.stage.hitArea = view.screen`, so the same rectangle must follow the resize
            const screen = view.screen;

            view.stage.addChild(new Graphics().rect(0, 0, 400, 400).fill(0x00ff00));
            view.resize(160, 120);
            app.render();

            expect([canvas.width, canvas.height]).toEqual([160, 120]);
            expect([screen.width, screen.height]).toEqual([160, 120]);
            expect(readPixel(canvas, 159, 119)).toEqual(green);
            expect([app.renderer.width, app.renderer.height]).toEqual([100, 100]);
        });

        it('resizes the renderer through the main view', async () =>
        {
            const app = trackForCleanup(await getApp({ width: 100, height: 100 }));

            app.mainView.resize(300, 200);

            expect([app.renderer.width, app.renderer.height]).toEqual([300, 200]);
        });

        it('follows its resizeTo element and draws to the far corner', async () =>
        {
            const { canvases, views } = await setupMultiViewApp();
            const [, canvas] = canvases;
            const [, view] = views;
            const panel = trackForCleanup(document.createElement('div'));

            panel.style.cssText = 'position: fixed; left: 400px; top: 200px; width: 150px; height: 90px;';
            document.body.appendChild(panel);

            view.stage.addChild(new Graphics().rect(0, 0, 400, 400).fill(0x00ff00));
            view.resizeTo = panel;

            expect([canvas.width, canvas.height]).toEqual([150, 90]);

            panel.style.width = '180px';
            panel.style.height = '140px';

            await waitFor(() => canvas.width === 180 && canvas.height === 140);

            expect(readPixel(canvas, 179, 139)).toEqual(green);
        });

        it('draws and hit-tests a resolution 2 view in CSS pixels', async () =>
        {
            const app = trackForCleanup(await getApp({ width: 100, height: 100, multiView: true, resolution: 1 }));
            // the starting CSS size differs from the view's, so the sizes below come from autoDensity
            const canvas = createCanvas({ left: 200, width: 30, height: 30 });
            const view = app.addView({ canvas, resolution: 2, autoDensity: true, width: 100, height: 80 });

            view.stage.addChild(new Graphics().rect(0, 0, 100, 80).fill(0x00ff00));

            const button = view.stage.addChild(new Graphics().rect(45, 35, 10, 10).fill(0x0000ff));
            const onDown = jest.fn();

            button.eventMode = 'static';
            button.on('pointerdown', (event) => onDown(event.global.x, event.global.y));

            app.render();

            const rect = canvas.getBoundingClientRect();

            expect(view.canvasView.resolution).toBe(2);
            expect(app.renderer.resolution).toBe(1);
            expect([rect.width, rect.height]).toEqual([100, 80]);
            expect([canvas.width, canvas.height]).toEqual([200, 160]);
            expect(readPixel(canvas, 198, 158)).toEqual(green);

            canvas.dispatchEvent(pointerEvent('pointerdown', { clientX: rect.left + 50, clientY: rect.top + 40 }));

            expect(onDown).toHaveBeenCalledTimes(1);
            expect(onDown).toHaveBeenCalledWith(50, 40);
        });
    });

    it('skips the clear for a view created with clear: false', async () =>
    {
        const { app, canvases, views } = await setupMultiViewApp({
            options: { background: 0xff0000 },
            viewOptions: { clear: false, clearColor: 0x0000ff },
        });
        const [, canvas] = canvases;
        const [, view] = views;

        view.stage.addChild(new Graphics().rect(0, 0, 50, 50).fill(0x00ff00));
        app.render();

        expect(readPixel(canvas, 25, 25)).toEqual(green);
        expect(readPixel(canvas, 75, 75)).not.toEqual(blue);
    });

    describe.each(backends)('on %s', (_name, options, test) =>
    {
        test('clears each canvas to its own color on every frame', async () =>
        {
            const { app, canvases } = await setupMultiViewApp({
                options: { ...options, background: 0xff0000 },
                viewOptions: { clearColor: 0x0000ff },
            });
            const [main, canvas] = canvases;

            // RenderView reuses one options object that renderer.render writes defaults into
            for (let frame = 0; frame < 3; frame++)
            {
                app.render();

                expect(readPixel(canvas, 50, 50)).toEqual(blue);
                expect(readPixel(main, 50, 50)).toEqual(red);
                expect(app.renderer.lastObjectRendered).toBe(app.stage);
            }
        });

        test('applies a clearColor changed between frames', async () =>
        {
            const { app, canvases, views } = await setupMultiViewApp({ options, viewOptions: { clearColor: 0x0000ff } });
            const [, canvas] = canvases;

            app.render();

            expect(readPixel(canvas, 50, 50)).toEqual(blue);

            views[1].clearColor = 0x00ff00;
            app.render();

            expect(readPixel(canvas, 50, 50)).toEqual(green);
        });

        test('releases a canvas on removeView and leaves it on the page', async () =>
        {
            const { app, canvases, views } = await setupMultiViewApp({ options });
            const [, canvas] = canvases;
            const [, view] = views;
            const { source } = view.canvasView;

            app.render();
            app.removeView(view);

            expect(source.destroyed).toBe(true);
            expect(hasCachedCanvasTexture(canvas)).toBe(false);
            expect(canvas.isConnected).toBe(true);
        });

        test('renders to a canvas added again after removeView, at its old size', async () =>
        {
            const { app } = await setupMultiViewApp({ views: 0, options: { ...options, resolution: 2 } });
            const canvas = createCanvas({ left: 200 });

            app.removeView(app.addView({ canvas }));

            const { width, height } = canvas;
            const view = app.addView({ canvas, clearColor: 0xff0000 });

            expect([canvas.width, canvas.height]).toEqual([width, height]);

            view.render();

            expect(readPixel(canvas, 4, 4)).toEqual(red);
        });

        test('renders to a removed canvas as a plain target', async () =>
        {
            const { app } = await setupMultiViewApp({ views: 0, options });
            const canvas = createCanvas({ left: 200 });

            app.removeView(app.addView({ canvas }));
            app.renderer.render({ container: new Container(), target: canvas, clearColor: 0x00ff00 });

            expect(readPixel(canvas, 4, 4)).toEqual(green);
        });

        test('keeps the source of a canvas rendered to before addView', async () =>
        {
            const { app } = await setupMultiViewApp({ views: 0, options });
            const canvas = createCanvas({ left: 200 });

            app.renderer.render({ container: new Container(), target: canvas });

            const view = app.addView({ canvas });
            const { source } = view.canvasView;

            app.removeView(view);

            expect(source.destroyed).toBe(false);
            expect(hasCachedCanvasTexture(canvas)).toBe(true);
        });
    });
});
