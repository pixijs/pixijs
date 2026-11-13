import { getWebGLRenderer } from '@test-utils';
import { Container, Graphics } from '~/scene';

function createCanvas(width: number, height: number): HTMLCanvasElement
{
    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;

    return canvas;
}

// drawImage into a scratch canvas reads back a 2d-presented WebGL multiView canvas
function readPixel(canvas: HTMLCanvasElement, x: number, y: number): number[]
{
    const scratch = createCanvas(canvas.width, canvas.height);
    const context = scratch.getContext('2d');

    context.drawImage(canvas, 0, 0);

    return [...context.getImageData(x, y, 1, 1).data];
}

function fill(width: number, height: number, color: number): Container
{
    return new Container({ children: [new Graphics().rect(0, 0, width, height).fill(color)] });
}

function sharedSize(renderer: Awaited<ReturnType<typeof getWebGLRenderer>>): number[]
{
    return [renderer.context.canvas.width, renderer.context.canvas.height];
}

describe('MultiView shared canvas shrink (WebGL)', () =>
{
    it('shrinks to the largest remaining view, per axis, when a view is removed', async () =>
    {
        const renderer = await getWebGLRenderer({ width: 16, height: 16, multiView: true });
        const wide = renderer.addView({ canvas: createCanvas(64, 8) });
        const tall = renderer.addView({ canvas: createCanvas(8, 48) });

        renderer.render({ container: new Container(), target: wide.canvas });
        renderer.render({ container: new Container(), target: tall.canvas });

        expect(sharedSize(renderer)).toEqual([64, 48]);

        renderer.removeView(tall);

        expect(sharedSize(renderer)).toEqual([64, 16]);

        renderer.removeView(wide);

        expect(sharedSize(renderer)).toEqual([16, 16]);

        renderer.destroy();
    });

    it('shrinks when a registered view or the main view gets smaller', async () =>
    {
        const renderer = await getWebGLRenderer({ width: 16, height: 16, multiView: true });
        const popout = renderer.addView({ canvas: createCanvas(64, 64) });

        renderer.render({ container: new Container(), target: popout.canvas });

        popout.source.resize(24, 20);

        expect(sharedSize(renderer)).toEqual([24, 20]);

        renderer.resize(40, 8);
        renderer.render({ container: new Container() });

        expect(sharedSize(renderer)).toEqual([40, 20]);

        renderer.resize(8, 8);

        expect(sharedSize(renderer)).toEqual([24, 20]);

        popout.source.resize(4, 4);

        expect(sharedSize(renderer)).toEqual([8, 8]);

        renderer.destroy();
    });

    it('draws every remaining view in full after the shrink', async () =>
    {
        const renderer = await getWebGLRenderer({ width: 16, height: 16, multiView: true, background: 0xff0000 });
        const big = renderer.addView({ canvas: createCanvas(64, 64) });
        const small = renderer.addView({ canvas: createCanvas(24, 24) });

        renderer.render({ container: fill(64, 64, 0x00ff00), target: big.canvas });
        renderer.removeView(big);

        renderer.render({ container: fill(24, 24, 0x0000ff), target: small.canvas });
        renderer.render({ container: fill(16, 16, 0x00ff00) });

        const smallCanvas = small.canvas as HTMLCanvasElement;
        const mainCanvas = renderer.canvas as HTMLCanvasElement;

        expect(readPixel(smallCanvas, 0, 0)).toEqual([0, 0, 255, 255]);
        expect(readPixel(smallCanvas, 23, 23)).toEqual([0, 0, 255, 255]);
        expect(readPixel(mainCanvas, 0, 0)).toEqual([0, 255, 0, 255]);
        expect(readPixel(mainCanvas, 15, 15)).toEqual([0, 255, 0, 255]);

        renderer.destroy();
    });
});
