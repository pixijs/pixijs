import { SmoothGraphics } from '../../graphics-smooth/shared/SmoothGraphics';
import { Graphics } from '../shared/Graphics';
import { GraphicsPath } from '../shared/path/GraphicsPath';
import '../init';
import '../../graphics-smooth/init';
import { getWebGLRenderer } from '@test-utils';
import { CanvasRenderer } from '~/rendering';
import { Container } from '~/scene';

import type { GraphicsContext } from '../shared/GraphicsContext';
import type { Renderer } from '~/rendering';

// a square from 10 to 90 with a hole from 30 to 70, which has no explicit fill rule
const path = 'M10 10H90V90H10Z M30 30V70H70V30Z';

const holeEdges = [[30, 50], [70, 50], [50, 30], [50, 70]];

async function getCanvasRenderer(): Promise<Renderer>
{
    const renderer = new CanvasRenderer();

    await renderer.init({ width: 100, height: 100 });

    return renderer;
}

describe.each([
    ['Graphics on WebGL', getWebGLRenderer, Graphics],
    ['Graphics on Canvas', getCanvasRenderer, Graphics],
    ['SmoothGraphics on WebGL', getWebGLRenderer, SmoothGraphics],
])('stroking a path with holes: %s', (_name, getRenderer, GraphicsClass) =>
{
    let renderer: Renderer;

    beforeAll(async () =>
    {
        renderer = await getRenderer();
    });

    afterAll(() => renderer.destroy());

    /**
     * Renders a context over opaque black
     * @param context - The context to render
     * @param frames - How many times to build and render it
     * @returns A function that reads the red channel at a point
     */
    function render(context: GraphicsContext, frames = 1): (x: number, y: number) => number
    {
        const background = new Graphics().rect(0, 0, 100, 100).fill(0x000000);
        const stage = new Container({ children: [background, new GraphicsClass(context)] });

        let pixels: Uint8ClampedArray | Uint8Array;

        for (let i = 0; i < frames; i++)
        {
            context['onUpdate']();
            pixels = renderer.extract.pixels({ target: stage, resolution: 1 }).pixels;
        }
        stage.destroy({ children: true });

        return (x, y) => pixels[((y * 100) + x) * 4];
    }

    it('should outline the holes of an svg path', () =>
    {
        const { context } = new Graphics().svg(`<svg><path d="${path}" fill="blue" stroke="red" stroke-width="6"/></svg>`);
        const red = render(context);

        expect(red(10, 50)).toBe(255);
        expect(holeEdges.map(([x, y]) => red(x, y))).toEqual([255, 255, 255, 255]);
        expect(red(50, 50)).toBe(0);
        expect(red(20, 50)).toBe(0);
    });

    it('should outline every hole of a path', () =>
    {
        const { context } = new Graphics().svg(`<svg>
            <path d="M10 10H90V90H10Z M20 20V40H40V20Z M60 60V80H80V60Z" fill="none" stroke="red" stroke-width="4"/>
        </svg>`);
        const red = render(context);

        expect([red(20, 30), red(40, 30), red(60, 70), red(80, 70)]).toEqual([255, 255, 255, 255]);
    });

    it('should outline the hole of any shape together with a cut', () =>
    {
        // only the second square has a hole
        const holed = new GraphicsPath('M2 2H12V12H2Z M20 20H90V90H20Z M30 30V80H80V30Z', true);
        const { context } = new Graphics()
            .path(holed)
            .stroke({ color: 'red', width: 4 })
            .rect(50, 50, 10, 10)
            .cut();
        const red = render(context, 2);

        expect([red(20, 55), red(30, 55), red(50, 55)]).toEqual([255, 255, 255]);
    });

    it('should draw the outline of each hole once', () =>
    {
        const stroke = { color: 'red', width: 6, alpha: 0.5 };
        const svg = new Graphics().svg(
            `<svg><path d="${path}" fill="none" stroke="red" stroke-opacity="0.5" stroke-width="6"/></svg>`
        ).context;
        const cut = new Graphics()
            .rect(10, 10, 80, 80)
            .fill('blue')
            .stroke(stroke)
            .rect(30, 30, 40, 40)
            .cut().context;

        for (const context of [svg, cut])
        {
            const red = render(context, 2);

            for (const [x, y] of [[10, 50], ...holeEdges])
            {
                expect(Math.abs(red(x, y) - 128)).toBeLessThanOrEqual(1);
            }
        }
    });

    it('should not outline a hole that was only cut from the fill', () =>
    {
        // fill() reuses the path of the stroke before it
        const context = new Graphics()
            .rect(10, 10, 80, 80)
            .stroke({ color: 'red', width: 6 })
            .fill('blue')
            .rect(30, 30, 40, 40)
            .cut().context;
        const red = render(context, 2);

        expect(holeEdges.map(([x, y]) => red(x, y))).toEqual([0, 0, 0, 0]);
    });
});
