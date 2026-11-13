import { getApp, getWebGLRenderer, getWebGPURenderer, itLocalOnly } from '@test-utils';
import { Container, Graphics } from '~/scene';

import type { ApplicationOptions } from '~/app';

function attachedCanvas(width = 16, height = 16): HTMLCanvasElement
{
    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;
    document.body.appendChild(canvas);

    return canvas;
}

// drawImage into a scratch canvas reads back both 2d-presented (WebGL multiView) and webgpu canvases
function readPixel(canvas: HTMLCanvasElement, x: number, y: number): number[]
{
    const scratch = document.createElement('canvas');

    scratch.width = canvas.width;
    scratch.height = canvas.height;

    const context = scratch.getContext('2d');

    context.drawImage(canvas, 0, 0);

    return [...context.getImageData(x, y, 1, 1).data];
}

function rect(size: number, color: number): Container
{
    return new Container({ children: [new Graphics().rect(0, 0, size, size).fill(color)] });
}

// a full-screen main stage and a minimap view whose stage only covers its top-left corner
async function renderMinimap(preference: ApplicationOptions['preference']): Promise<number[][]>
{
    const app = await getApp({
        preference,
        multiView: true,
        width: 16,
        height: 16,
        background: 0xff0000,
        clearBeforeRender: false,
    });

    app.stage.addChild(rect(16, 0x00ff00));

    const canvasB = attachedCanvas();
    const minimap = app.addView({ canvas: canvasB, clearColor: 0x0000ff });

    minimap.stage.addChild(rect(4, 0xffff00));

    app.render();

    const pixels = [readPixel(canvasB, 2, 2), readPixel(canvasB, 12, 12)];

    app.destroy(true, true);
    canvasB.remove();

    return pixels;
}

describe('MultiView clearBeforeRender', () =>
{
    it('clears an added view to its clearColor when the app sets clearBeforeRender: false', async () =>
    {
        expect(await renderMinimap('webgl')).toEqual([[255, 255, 0, 255], [0, 0, 255, 255]]);
    });

    it('clears a raw canvas target to the background when clearBeforeRender is false', async () =>
    {
        const renderer = await getWebGLRenderer({
            multiView: true,
            width: 16,
            height: 16,
            background: 0xff0000,
            clearBeforeRender: false,
        });
        const canvasB = attachedCanvas();

        renderer.render(rect(16, 0x00ff00));
        renderer.render({ container: new Container(), target: canvasB });

        expect(readPixel(canvasB, 8, 8)).toEqual([255, 0, 0, 255]);

        renderer.destroy();
        canvasB.remove();
    });

    it('still skips the clear when the main canvas is passed as a raw target', async () =>
    {
        const renderer = await getWebGLRenderer({
            multiView: true,
            width: 16,
            height: 16,
            background: 0xff0000,
            clearBeforeRender: false,
        });
        const canvas = renderer.canvas as HTMLCanvasElement;

        renderer.render(rect(16, 0x00ff00));
        renderer.render({ container: new Container(), target: canvas });

        expect(readPixel(canvas, 8, 8)).toEqual([0, 255, 0, 255]);

        renderer.destroy();
    });
});

describe('MultiView clearBeforeRender (WebGPU)', () =>
{
    itLocalOnly('clears an added view to its clearColor when the app sets clearBeforeRender: false', async () =>
    {
        expect(await renderMinimap('webgpu')).toEqual([[255, 255, 0, 255], [0, 0, 255, 255]]);
    });

    itLocalOnly('clears a raw canvas target to the background when clearBeforeRender is false', async () =>
    {
        const renderer = await getWebGPURenderer({
            width: 16,
            height: 16,
            background: 0xff0000,
            clearBeforeRender: false,
        });
        const canvasB = attachedCanvas();

        renderer.render({ container: new Container(), target: canvasB });

        expect(readPixel(canvasB, 8, 8)).toEqual([255, 0, 0, 255]);

        renderer.destroy();
        canvasB.remove();
    });
});
