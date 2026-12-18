import { getWebGLRenderer } from '@test-utils';
import { Container } from '~/scene';

import type { WebGLRenderer } from '../../../gl/WebGLRenderer';

let renderer: WebGLRenderer;

afterEach(() =>
{
    renderer?.destroy();
    renderer = null;
});

function centrePixel(): number[]
{
    const gl = renderer.gl;
    const pixel = new Uint8Array(4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(50, 50, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);

    return Array.from(pixel);
}

function difference(actual: number[], expected: number[]): number
{
    return Math.max(...actual.map((value, i) => Math.abs(value - expected[i])));
}

describe('Background clear', () =>
{
    it('should clear a fully transparent background to transparent black', async () =>
    {
        renderer = await getWebGLRenderer({ backgroundColor: 0xff00ff, backgroundAlpha: 0 });

        renderer.render(new Container());

        expect(difference(centrePixel(), [0, 0, 0, 0])).toBeLessThanOrEqual(1);
    });

    it('should premultiply a semi transparent background', async () =>
    {
        renderer = await getWebGLRenderer({ backgroundColor: 0xff00ff, backgroundAlpha: 0.5 });

        renderer.render(new Container());

        expect(difference(centrePixel(), [128, 0, 128, 128])).toBeLessThanOrEqual(1);
    });

    it('should premultiply the default colour of renderer.clear()', async () =>
    {
        renderer = await getWebGLRenderer({ backgroundColor: 0xff00ff, backgroundAlpha: 0.5 });

        renderer.render(new Container());
        renderer.clear();

        expect(difference(centrePixel(), [128, 0, 128, 128])).toBeLessThanOrEqual(1);
    });

    it('should keep a straight clear colour when the context is not premultiplied', async () =>
    {
        renderer = await getWebGLRenderer({ backgroundColor: 0xff00ff, backgroundAlpha: 0.5, premultipliedAlpha: false });

        renderer.render(new Container());

        expect(difference(centrePixel(), [255, 0, 255, 128])).toBeLessThanOrEqual(1);
    });

    it('should leave an opaque background unchanged', async () =>
    {
        renderer = await getWebGLRenderer({ backgroundColor: 0xff00ff, backgroundAlpha: 1 });

        renderer.render(new Container());

        expect(difference(centrePixel(), [255, 0, 255, 255])).toBeLessThanOrEqual(1);
    });
});
