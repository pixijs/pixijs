import '~/advanced-blend-modes/init';
import '~/rendering/init';
import '~/scene/graphics/init';
import { describeLocalOnly, getWebGLRenderer, getWebGPURenderer } from '@test-utils';
import { BufferImageSource, RendererType, RenderTexture, Texture, TexturePool } from '~/rendering';
import { Container, Graphics, Sprite } from '~/scene';

import type { Renderer } from '~/rendering';

const size = 8;
const frontColor = [50, 150, 224];
const backColor = [180, 100, 52];

function premultiply(pixel: number[]): number[]
{
    return [...pixel.slice(0, 3).map((channel) => Math.round(channel * pixel[3] / 255)), pixel[3]];
}

function reference(backAlpha: number, frontAlpha: number): number[]
{
    const canvas = document.createElement('canvas');

    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d');

    context.fillStyle = `rgba(${backColor.join(',')}, ${backAlpha / 255})`;
    context.fillRect(0, 0, 1, 1);
    context.globalCompositeOperation = 'darken';
    context.fillStyle = `rgba(${frontColor.join(',')}, ${frontAlpha / 255})`;
    context.fillRect(0, 0, 1, 1);

    return premultiply(Array.from(context.getImageData(0, 0, 1, 1).data));
}

function darkenSuite(createRenderer: () => Promise<Renderer>): void
{
    const cases = [
        ['opaque backdrop', 255, 128],
        ['translucent backdrop', 128, 128],
        ['transparent backdrop', 0, 128],
        ['transparent source', 128, 0],
        ['opaque input', 255, 255],
    ] as const;

    for (const [name, backAlpha, frontAlpha] of cases)
    {
        it.each(['premultiplied-alpha', 'no-premultiply-alpha'] as const)(
            `should match Canvas 2D on ${name} with %s`,
            async (alphaMode) =>
            {
                const renderer = await createRenderer();
                const target = RenderTexture.create({ width: size, height: size });
                const stage = new Container();
                const backdrop = new Graphics().rect(0, 0, size, size)
                    .fill({ color: 0xb46434, alpha: backAlpha / 255 });
                const pixel = [...frontColor, frontAlpha];
                const texel = alphaMode === 'premultiplied-alpha' ? premultiply(pixel) : pixel;
                const resource = new Uint8Array(size * size * 4);

                for (let offset = 0; offset < resource.length; offset += 4)
                {
                    resource.set(texel, offset);
                }

                const texture = new Texture({
                    source: new BufferImageSource({ width: size, height: size, resource, format: 'rgba8unorm', alphaMode }),
                });
                const front = new Sprite(texture);

                front.blendMode = 'darken';
                stage.addChild(backdrop, front);

                try
                {
                    renderer.render({ container: stage, target, clear: true, clearColor: [0, 0, 0, 0] });

                    const { pixels } = renderer.extract.pixels(target);
                    const offset = ((4 * size) + 4) * 4;
                    const raw = Array.from(pixels.subarray(offset, offset + 4));
                    // WebGL uses readPixels; WebGPU extraction goes through Canvas 2D.
                    const actual = renderer.type === RendererType.WEBGPU ? premultiply(raw) : raw;
                    const expected = reference(backAlpha, frontAlpha);

                    expect(Math.max(...actual.map((channel, index) => Math.abs(channel - expected[index]))))
                        .toBeLessThanOrEqual(2);
                }
                finally
                {
                    stage.destroy({ children: true });
                    texture.destroy(true);
                    target.destroy(true);
                    TexturePool.clear();
                    renderer.destroy();
                }
            },
        );
    }
}

describe('Darken blend mode with WebGL', () =>
{
    darkenSuite(() => getWebGLRenderer({ width: size, height: size, useBackBuffer: true }));
});

describeLocalOnly('Darken blend mode with WebGPU', () =>
{
    darkenSuite(() => getWebGPURenderer({ width: size, height: size }));
});
