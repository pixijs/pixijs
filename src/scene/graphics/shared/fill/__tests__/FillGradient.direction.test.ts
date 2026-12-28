import { FillGradient } from '../FillGradient';
import { getWebGLRenderer } from '@test-utils';
import { Graphics } from '~/scene';

import type { TextureSpace } from '../../FillTypes';
import type { Renderer, WRAP_MODE } from '~/rendering';

const width = 120;
const height = 60;
// the gradient texture has 256 steps, so allow for rounding
const tolerance = 8;
const colorStops = [{ offset: 0, color: 'red' }, { offset: 1, color: 'blue' }];

type Line = [x0: number, y0: number, x1: number, y1: number];

// Draws the gradient with the browser's own canvas gradient, the reference for the expected pixels.
function getNativePixels([x0, y0, x1, y1]: Line, textureSpace: TextureSpace): Uint8ClampedArray
{
    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    const isLocal = textureSpace === 'local';
    const gradient = isLocal
        ? context.createLinearGradient(x0, y0, x1, y1)
        : context.createLinearGradient(x0 * width, y0 * height, x1 * width, y1 * height);

    colorStops.forEach(({ offset, color }) => gradient.addColorStop(offset, color));
    context.fillStyle = gradient;

    // a local gradient stretches with the shape
    if (isLocal) context.scale(width, height);
    context.fillRect(0, 0, isLocal ? 1 : width, isLocal ? 1 : height);

    return context.getImageData(0, 0, width, height).data;
}

// The largest channel difference between a gradient filled Graphics and the native canvas gradient.
function getMaxDifference(renderer: Renderer, line: Line, textureSpace: TextureSpace, wrapMode: WRAP_MODE): number
{
    const [x0, y0, x1, y1] = line;
    const isLocal = textureSpace === 'local';
    const scaleX = isLocal ? 1 : width;
    const scaleY = isLocal ? 1 : height;
    const gradient = new FillGradient({
        type: 'linear',
        start: { x: x0 * scaleX, y: y0 * scaleY },
        end: { x: x1 * scaleX, y: y1 * scaleY },
        colorStops,
        textureSpace,
        wrapMode,
    });
    const graphics = new Graphics().rect(0, 0, width, height).fill(gradient);

    const { pixels } = renderer.extract.pixels(graphics);
    const expected = getNativePixels(line, textureSpace);
    let maxDifference = 0;

    for (let i = 0; i < expected.length; i++)
    {
        maxDifference = Math.max(maxDifference, Math.abs(expected[i] - pixels[i]));
    }

    graphics.destroy();
    gradient.destroy();

    return maxDifference;
}

describe('FillGradient direction', () =>
{
    let renderer: Renderer;

    beforeAll(async () =>
    {
        renderer = await getWebGLRenderer({ width, height });
    });

    afterAll(() =>
    {
        renderer.destroy();
    });

    describe.each<TextureSpace>(['local', 'global'])('linear gradient in %s space', (textureSpace) =>
    {
        const edgeToEdge: [string, Line][] = [
            ['left to right', [0, 0, 1, 0]],
            ['right to left', [1, 0, 0, 0]],
            ['top to bottom', [0, 0, 0, 1]],
            ['bottom to top', [0, 1, 0, 0]],
            ['top left to bottom right', [0, 0, 1, 1]],
            ['bottom right to top left', [1, 1, 0, 0]],
            ['bottom left to top right', [0, 1, 1, 0]],
            ['top right to bottom left', [1, 0, 0, 1]],
        ];

        it.each(edgeToEdge)('should run from %s', (_, line) =>
        {
            expect(getMaxDifference(renderer, line, textureSpace, 'clamp-to-edge')).toBeLessThanOrEqual(tolerance);
        });

        it.each(edgeToEdge)('should run from %s with mirror-repeat', (_, line) =>
        {
            expect(getMaxDifference(renderer, line, textureSpace, 'mirror-repeat')).toBeLessThanOrEqual(tolerance);
        });

        it.each<[string, Line]>([
            ['left to right', [0.25, 0, 0.75, 0]],
            ['bottom to top', [0, 0.75, 0, 0.25]],
            ['bottom left to top right', [0.25, 0.75, 0.75, 0.25]],
        ])('should start and end inside the shape, %s', (_, line) =>
        {
            expect(getMaxDifference(renderer, line, textureSpace, 'clamp-to-edge')).toBeLessThanOrEqual(tolerance);
        });
    });

    it('should run from bottom left to top right in local space when the shape is not at the origin', () =>
    {
        const gradient = new FillGradient({ start: { x: 0, y: 1 }, end: { x: 1, y: 0 }, colorStops });
        const graphics = new Graphics().rect(30, 10, width, height).fill(gradient);
        const { pixels } = renderer.extract.pixels(graphics);
        const expected = getNativePixels([0, 1, 1, 0], 'local');

        graphics.destroy();
        gradient.destroy();

        expect(pixels).toHaveLength(expected.length);
        expect(Math.max(...expected.map((value, i) => Math.abs(value - pixels[i])))).toBeLessThanOrEqual(tolerance);
    });
});
