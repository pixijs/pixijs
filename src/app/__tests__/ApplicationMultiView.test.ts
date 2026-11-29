import {
    cleanupAfterEach,
    createCanvas,
    getApp,
    pointerEvent,
    readPixel,
    setupMultiViewApp,
    trackForCleanup,
} from '@test-utils';
import { Container, Graphics } from '~/scene';

const red = [255, 0, 0, 255];
const green = [0, 255, 0, 255];
const blue = [0, 0, 255, 255];

describe('Application multiView', () =>
{
    cleanupAfterEach();

    it('exposes the main view as the only view, wrapping the main canvas and stage', async () =>
    {
        const app = trackForCleanup(await getApp());

        expect(app.views).toEqual([app.mainView]);
        expect(app.mainView.isMain).toBe(true);
        expect(app.mainView.canvas).toBe(app.renderer.canvas);
        expect(app.mainView.stage).toBe(app.stage);
    });

    it('keeps app.stage and mainView.stage the same container', async () =>
    {
        const app = trackForCleanup(await getApp());
        const stage = new Container();

        app.stage = stage;

        expect(app.mainView.stage).toBe(stage);
        expect(app.stage).toBe(stage);
    });

    it('renders the stage of a single-view application to its canvas', async () =>
    {
        const app = trackForCleanup(await getApp({ width: 100, height: 100, background: 0xff0000 }));
        const canvas = app.canvas as HTMLCanvasElement;

        app.stage.addChild(new Graphics().rect(0, 0, 50, 50).fill(0x00ff00));
        app.render();

        expect(readPixel(canvas, 25, 25)).toEqual(green);
        expect(readPixel(canvas, 75, 75)).toEqual(red);
        expect(app.renderer.lastObjectRendered).toBe(app.stage);
    });

    it('adds a view after the main view and renders it every frame', async () =>
    {
        const app = trackForCleanup(await getApp({ width: 100, height: 100, multiView: true }));
        const canvas = createCanvas({ left: 200 });
        const view = app.addView({ canvas });
        const fill = view.stage.addChild(new Graphics().rect(0, 0, 100, 100).fill(0xffffff));

        expect(view.isMain).toBe(false);
        expect(app.views).toEqual([app.mainView, view]);

        fill.tint = 0x00ff00;
        app.render();

        expect(readPixel(canvas, 50, 50)).toEqual(green);

        fill.tint = 0x0000ff;
        app.render();

        expect(readPixel(canvas, 50, 50)).toEqual(blue);
        // a render to an added canvas never replaces the main stage as the main canvas's hit-test root
        expect(app.renderer.lastObjectRendered).toBe(app.stage);
    });

    it('renders a dashboard of views, each canvas showing its own stage', async () =>
    {
        const { app, canvases, views } = await setupMultiViewApp({ views: 3 });
        const colors = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00];
        const expected = [red, green, blue, [255, 255, 0, 255]];

        views.forEach((view, i) => view.stage.addChild(new Graphics().rect(0, 0, 100, 100).fill(colors[i])));

        app.render();

        canvases.forEach((canvas, i) =>
        {
            expect(readPixel(canvas, 50, 50)).toEqual(expected[i]);
        });
    });

    it('returns the existing view when a canvas is added twice, and fires its events once', async () =>
    {
        const { app, canvases, views } = await setupMultiViewApp();
        const [, canvas] = canvases;
        const [main, view] = views;
        const onDown = jest.fn();

        expect(app.addView({ canvas })).toBe(view);
        expect(app.views).toEqual([main, view]);

        view.stage.addChild(new Graphics({ eventMode: 'static' }).rect(0, 0, 100, 100).fill(0xffffff))
            .on('pointerdown', onDown);
        app.render();
        canvas.dispatchEvent(pointerEvent('pointerdown', { clientX: 250, clientY: 50 }));

        expect(onDown).toHaveBeenCalledTimes(1);
    });

    it('skips a disabled view', async () =>
    {
        const { app, canvases, views } = await setupMultiViewApp({ viewOptions: { clearColor: 0xff0000 } });
        const [, canvas] = canvases;
        const [, view] = views;

        app.render();

        expect(readPixel(canvas, 50, 50)).toEqual(red);

        view.enabled = false;
        view.clearColor = 0x00ff00;
        app.render();

        expect(readPixel(canvas, 50, 50)).toEqual(red);
    });

    it('removes an added view but never the main view', async () =>
    {
        const { app, views } = await setupMultiViewApp();
        const [main, view] = views;

        expect(app.removeView(view)).toBe(true);
        expect(app.views).toEqual([main]);
        expect(app.removeView(view)).toBe(false);
        expect(app.removeView(main)).toBe(false);
        expect(app.views).toEqual([main]);
    });

    it('destroys a removed view\'s stage children when given stage destroy options', async () =>
    {
        const { app, views } = await setupMultiViewApp();
        const [, view] = views;
        const child = view.stage.addChild(new Container());

        expect(app.removeView(view, { children: true })).toBe(true);
        expect(child.destroyed).toBe(true);
    });

    it('drops a directly destroyed view from app.views', async () =>
    {
        const { app, views } = await setupMultiViewApp();
        const [main, view] = views;

        view.destroy();

        expect(app.views).toEqual([main]);
        expect(app.removeView(view)).toBe(false);
        expect(() => app.render()).not.toThrow();
    });

    it('destroys added views and their stages with the application', async () =>
    {
        const { app, views } = await setupMultiViewApp();
        const { stage } = views[1];

        app.destroy(true, true);

        expect(stage.destroyed).toBe(true);
    });
});
