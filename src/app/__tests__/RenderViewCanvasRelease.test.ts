import { getApp, itLocalOnly } from '@test-utils';
import { hasCachedCanvasTexture } from '~/rendering';
import { Container } from '~/scene';

import type { ApplicationOptions } from '../Application';

function attachedCanvas(width = 64, height = 64): HTMLCanvasElement
{
    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;
    document.body.appendChild(canvas);

    return canvas;
}

// drawImage into a scratch canvas works for 2d-presented and webgpu canvases alike
function readPixel(canvas: HTMLCanvasElement, x = 4, y = 4): number[]
{
    const scratch = document.createElement('canvas');

    scratch.width = canvas.width;
    scratch.height = canvas.height;

    const context = scratch.getContext('2d');

    context.drawImage(canvas, 0, 0);

    return [...context.getImageData(x, y, 1, 1).data];
}

function canvasReleaseTests(appOptions: Partial<ApplicationOptions>, test: typeof it)
{
    test('releases a user canvas on removeView and leaves it in the DOM', async () =>
    {
        const app = await getApp(appOptions);
        const canvas = attachedCanvas();
        const view = app.addView({ canvas });
        const source = view.canvasView.source;

        app.render();
        app.removeView(view);

        expect(source.destroyed).toBe(true);
        expect(hasCachedCanvasTexture(canvas)).toBe(false);
        expect(canvas.isConnected).toBe(true);

        app.destroy(true);
        canvas.remove();
    });

    test('re-adds a removed canvas at the same size and renders to it', async () =>
    {
        const app = await getApp({ ...appOptions, resolution: 2 });
        const canvas = attachedCanvas();

        app.removeView(app.addView({ canvas }));

        const { width, height } = canvas;
        const view = app.addView({ canvas, clearColor: 0xff0000 });

        expect([canvas.width, canvas.height]).toEqual([width, height]);

        view.render();

        expect(readPixel(canvas)).toEqual([255, 0, 0, 255]);

        app.destroy(true);
        canvas.remove();
    });

    test('renders to a removed canvas as a plain target', async () =>
    {
        const app = await getApp(appOptions);
        const canvas = attachedCanvas();

        app.removeView(app.addView({ canvas }));

        app.renderer.render({ container: new Container(), target: canvas, clearColor: 0x00ff00 });

        expect(readPixel(canvas)).toEqual([0, 255, 0, 255]);

        app.destroy(true);
        canvas.remove();
    });

    test('keeps the source of a canvas rendered to before addView', async () =>
    {
        const app = await getApp(appOptions);
        const canvas = attachedCanvas();

        app.renderer.render({ container: new Container(), target: canvas });

        const view = app.addView({ canvas });
        const source = view.canvasView.source;

        app.removeView(view);

        expect(source.destroyed).toBe(false);
        expect(hasCachedCanvasTexture(canvas)).toBe(true);

        app.destroy(true);
        canvas.remove();
    });
}

describe('RenderView canvas release', () =>
{
    canvasReleaseTests({ multiView: true }, it);
});

describe('RenderView canvas release (WebGPU)', () =>
{
    canvasReleaseTests({ preference: 'webgpu' }, itLocalOnly);
});
