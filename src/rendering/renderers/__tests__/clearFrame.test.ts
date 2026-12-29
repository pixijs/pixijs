import { RenderTarget } from '../shared/renderTarget/RenderTarget';
import { TextureSource } from '../shared/texture/sources/TextureSource';
import { Texture } from '../shared/texture/Texture';
import { describeLocalOnly, getWebGLRenderer, getWebGPURenderer } from '@test-utils';
import { Rectangle } from '~/maths';
import { Container, Graphics } from '~/scene';

import type { Renderer } from '../types';

const RED = [255, 0, 0, 255];
const GREEN = [0, 255, 0, 255];
const BLUE = [0, 0, 255, 255];
const EMPTY = [0, 0, 0, 0];

function box(color: string, width: number, height: number): Container
{
    return new Container({ children: [new Graphics().rect(0, 0, width, height).fill(color)] });
}

function makeAtlas(renderer: Renderer, options: { resolution?: number, antialias?: boolean } = {}): Texture
{
    const atlas = new Texture({ source: new TextureSource({ width: 64, height: 64, ...options }) });

    renderer.render({ container: box('red', 64, 64), target: atlas, clear: true });

    return atlas;
}

function pixelReader(renderer: Renderer, texture: Texture): (x: number, y: number) => number[]
{
    const { pixels, width } = renderer.extract.pixels(texture);
    const scale = width / 64;

    return (x, y) =>
    {
        const i = ((y * scale * width) + (x * scale)) * 4;

        return Array.from(pixels.slice(i, i + 4));
    };
}

function runTests(getRenderer: () => Promise<Renderer>)
{
    let renderer: Renderer;

    beforeEach(async () => { renderer = await getRenderer(); });
    afterEach(() => renderer.destroy());

    it.each([
        ['a plain texture', {}],
        ['an antialiased texture', { antialias: true }],
        ['a texture with a resolution', { resolution: 2 }],
    ])('should only clear the frame of %s', (_name, options) =>
    {
        const atlas = makeAtlas(renderer, options);
        const region = new Texture({ source: atlas.source, frame: new Rectangle(32, 8, 24, 16) });

        renderer.render({ container: box('blue', 8, 8), target: region, clear: true });

        const at = pixelReader(renderer, atlas);

        // drawn, then cleared, then the four sides around the frame
        expect(at(34, 10)).toEqual(BLUE);
        expect(at(50, 20)).toEqual(EMPTY);
        expect(at(30, 12)).toEqual(RED);
        expect(at(58, 12)).toEqual(RED);
        expect(at(40, 6)).toEqual(RED);
        expect(at(40, 26)).toEqual(RED);
        expect(at(40, 50)).toEqual(RED);
    });

    it('should clear the frame to the clear color', () =>
    {
        const atlas = makeAtlas(renderer);
        const region = new Texture({ source: atlas.source, frame: new Rectangle(0, 0, 32, 32) });

        renderer.render({ container: new Container(), target: region, clear: true, clearColor: 'lime' });

        const at = pixelReader(renderer, atlas);

        expect(at(10, 10)).toEqual(GREEN);
        expect(at(40, 10)).toEqual(RED);
        expect(at(10, 40)).toEqual(RED);
    });

    it('should clear the frame of a target with a stencil', () =>
    {
        const atlas = makeAtlas(renderer);
        const region = new Texture({ source: atlas.source, frame: new Rectangle(32, 0, 32, 32) });
        const drawMasked = () =>
        {
            const container = box('blue', 32, 32);
            const mask = new Graphics().circle(16, 16, 8).fill('white');

            container.addChild(mask);
            container.mask = mask;
            renderer.render({ container: new Container({ children: [container] }), target: region, clear: true });
        };

        // the first render adds the stencil to the target, the second one clears it
        drawMasked();
        drawMasked();

        const at = pixelReader(renderer, atlas);

        expect(at(48, 16)).toEqual(BLUE);
        expect(at(34, 2)).toEqual(EMPTY);
        expect(at(10, 10)).toEqual(RED);
    });

    it('should clear the frame of every color attachment, when asked to', () =>
    {
        const textures = [makeAtlas(renderer), makeAtlas(renderer)];
        const target = new RenderTarget({ colorTextures: textures });
        const container = new Container();

        container.onRender = () =>
        {
            renderer.renderTarget.push({
                target, clear: true, clearColor: [0, 1, 0, 1], frame: new Rectangle(32, 0, 32, 32), clearFrame: true
            });
            renderer.renderTarget.finishRenderPass();
            renderer.renderTarget.pop();
        };
        renderer.render(container);

        for (const texture of textures)
        {
            const at = pixelReader(renderer, texture);

            expect(at(40, 10)).toEqual(GREEN);
            expect(at(10, 10)).toEqual(RED);
            expect(at(40, 40)).toEqual(RED);
        }
    });

    it('should clear the whole surface when a texture is bound directly', () =>
    {
        const atlas = makeAtlas(renderer);
        const region = new Texture({ source: atlas.source, frame: new Rectangle(0, 0, 32, 32) });
        const container = new Container();

        // filters and masks bind pooled textures this way, and sample outside of the frame
        container.onRender = () =>
        {
            renderer.renderTarget.push({ target: region, clear: true });
            renderer.renderTarget.finishRenderPass();
            renderer.renderTarget.pop();
        };
        renderer.render(container);

        const at = pixelReader(renderer, atlas);

        expect(at(10, 10)).toEqual(EMPTY);
        expect(at(50, 50)).toEqual(EMPTY);
    });
}

// WebGPU first: its batches break when a WebGL renderer with fewer texture units ran before it (#12420)
describeLocalOnly('clearing a texture frame (WebGPU)', () =>
{
    runTests(() => getWebGPURenderer());
});

describe('clearing a texture frame (WebGL)', () =>
{
    runTests(() => getWebGLRenderer());
});
