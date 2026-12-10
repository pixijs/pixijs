import { Culler } from '../Culler';
import { CullerPlugin } from '../CullerPlugin';
import { cleanupAfterEach, createCanvas, getApp, readPixel, setupMultiViewApp, trackForCleanup } from '@test-utils';
import { extensions } from '~/extensions';
import { Graphics } from '~/scene';

import type { Container } from '~/scene';

const red = [255, 0, 0, 255];
const green = [0, 255, 0, 255];

/**
 * Adds a cullable 10x10 square to a stage
 * @param stage - the stage to add it to
 * @param x - its x position
 * @param y - its y position
 * @param color - its fill color
 */
function cullableSquare(stage: Container, x: number, y: number, color = 0x00ff00): Graphics
{
    const square = stage.addChild(new Graphics().rect(0, 0, 10, 10).fill(color));

    square.cullable = true;
    square.position.set(x, y);

    return square;
}

describe('CullerPlugin multiView', () =>
{
    cleanupAfterEach();

    beforeEach(() =>
    {
        Culler.shared = new Culler();
        extensions.add(CullerPlugin);
    });

    afterEach(() =>
    {
        extensions.remove(CullerPlugin);
    });

    // updateTransform: true makes the culler refresh world transforms during cull, so freshly positioned
    // objects are culled on the very first render

    it('culls and renders the main stage of a single-view application', async () =>
    {
        const app = trackForCleanup(await getApp({ width: 100, height: 100, culler: { updateTransform: true } }));
        const offScreen = cullableSquare(app.stage, 200, 200);
        const onScreen = cullableSquare(app.stage, 10, 10);

        app.render();

        expect(offScreen.culled).toBe(true);
        expect(onScreen.culled).toBe(false);
        expect(readPixel(app.canvas as HTMLCanvasElement, 15, 15)).toEqual(green);
        expect(app.renderer.lastObjectRendered).toBe(app.stage);
    });

    it('culls and renders each enabled view, ending on the main stage', async () =>
    {
        const { app, canvases, views } = await setupMultiViewApp({ options: { culler: { updateTransform: true } } });
        const [, view] = views;
        const inside = cullableSquare(view.stage, 10, 10);
        const outside = cullableSquare(view.stage, 200, 200);

        app.render();

        expect(inside.culled).toBe(false);
        expect(outside.culled).toBe(true);
        expect(readPixel(canvases[1], 15, 15)).toEqual(green);
        expect(app.renderer.lastObjectRendered).toBe(app.stage);
    });

    it('neither culls nor renders a disabled view', async () =>
    {
        const { app, canvases, views } = await setupMultiViewApp({
            options: { culler: { updateTransform: true } },
            viewOptions: { clearColor: 0xff0000 },
        });
        const [, view] = views;
        const mainSquare = cullableSquare(app.stage, 200, 200);
        const disabledSquare = cullableSquare(view.stage, 200, 200);

        view.enabled = false;
        app.render();

        expect(mainSquare.culled).toBe(true);
        expect(disabledSquare.culled).toBe(false);
        expect(readPixel(canvases[1], 50, 50)).toEqual([0, 0, 0, 0]);
    });

    it('culls a shared stage against each view\'s screen, so a small view never hides what the main view shows', async () =>
    {
        const app = trackForCleanup(await getApp({
            width: 400,
            height: 400,
            multiView: true,
            culler: { updateTransform: true },
        }));
        const small = createCanvas({ left: 500, width: 100, height: 100 });

        app.addView({ canvas: small, stage: app.stage });

        const near = cullableSquare(app.stage, 10, 10);
        const far = cullableSquare(app.stage, 300, 300, 0xff0000);

        app.render();

        expect(readPixel(app.canvas as HTMLCanvasElement, 305, 305)).toEqual(red);
        expect(readPixel(small, 15, 15)).toEqual(green);
        // the small view culls last, against its own 100x100 screen
        expect(far.culled).toBe(true);
        expect(near.culled).toBe(false);
    });
});
