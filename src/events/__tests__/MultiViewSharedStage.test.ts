import { attachCanvas, cleanupAfterEach, createCanvas, getApp, pointerEvent, trackForCleanup } from '@test-utils';
import { Graphics } from '~/scene';

import type { FederatedPointerEvent } from '../FederatedPointerEvent';
import type { Application } from '~/app';
import type { Container } from '~/scene';

function addTarget(stage: Container, x: number): Graphics
{
    const target = stage.addChild(new Graphics().rect(0, 0, 50, 50).fill(0xffffff));

    target.position.set(x, 0);
    target.eventMode = 'static';

    return target;
}

/** Collects the global position of each event a listener receives */
function globals(): { points: number[][]; listener: (event: FederatedPointerEvent) => void }
{
    const points: number[][] = [];

    return { points, listener: (event) => points.push([event.global.x, event.global.y]) };
}

// A minimap that renders the main stage: app.addView({ canvas, stage: app.stage }). The main canvas is at
// client (0, 0) and the minimap at client (200, 0), both 100x100.
async function setupMinimap(): Promise<{ app: Application; minimap: HTMLCanvasElement }>
{
    const app = trackForCleanup(await getApp({ width: 100, height: 100, multiView: true }));

    attachCanvas(app.canvas as HTMLCanvasElement);

    const minimap = createCanvas({ left: 200 });

    app.addView({ canvas: minimap, stage: app.stage });

    return { app, minimap };
}

describe('Multi-view events on a shared stage', () =>
{
    cleanupAfterEach();

    it('fires a click on the shared-stage object under the minimap pointer', async () =>
    {
        const { app, minimap } = await setupMinimap();
        const target = addTarget(app.stage, 0);
        const clicks = globals();

        target.on('click', clicks.listener);
        app.render();

        minimap.dispatchEvent(pointerEvent('pointerdown', { clientX: 225, clientY: 25 }));
        minimap.dispatchEvent(pointerEvent('pointerup', { clientX: 225, clientY: 25 }));

        expect(clicks.points).toEqual([[25, 25]]);
    });

    it('hovers the shared stage once, through the main canvas only', async () =>
    {
        const { app } = await setupMinimap();
        const target = addTarget(app.stage, 0);
        // part of the world left of both canvases; the minimap maps client (25, 25) onto it
        const offCanvas = addTarget(app.stage, -200);
        const targetOvers = globals();
        const offCanvasOver = jest.fn();

        target.on('pointerover', targetOvers.listener);
        offCanvas.on('pointerover', offCanvasOver);
        app.render();

        document.dispatchEvent(pointerEvent('pointermove', { clientX: 25, clientY: 25 }));

        expect(targetOvers.points).toEqual([[25, 25]]);
        expect(offCanvasOver).not.toHaveBeenCalled();
    });
});
