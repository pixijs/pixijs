import { RenderTexture } from '../../texture/RenderTexture';
import { ExternalSource } from '../../texture/sources/ExternalSource';
import { TextureSource } from '../../texture/sources/TextureSource';
import { Texture } from '../../texture/Texture';
import { describeLocalOnly, getWebGLRenderer, getWebGPURenderer } from '@test-utils';
import { Graphics } from '~/scene';

import type { WebGPURenderer } from '../../../gpu/WebGPURenderer';
import type { Renderer } from '../../../types';

function texture(format: TextureSource['format']): Texture
{
    return new Texture({ source: new TextureSource({ width: 4, height: 4, resolution: 1, format }) });
}

function describeExtract(name: string, getRenderer: () => Promise<Renderer>, describeFn = describe)
{
    describeFn(`ExtractSystem formats it can't read (${name})`, () =>
    {
        let renderer: Renderer;

        beforeEach(async () =>
        {
            renderer = await getRenderer();
        });

        afterEach(() =>
        {
            renderer.destroy();
        });

        it.each(['r32uint', 'rg16sint', 'rgba16float', 'r32float', 'depth24plus'] as const)(
            'throws for %s, naming the format',
            (format) =>
            {
                const unreadable = texture(format);
                const message = `can't read ${format} textures`;

                expect(() => renderer.extract.pixels(unreadable)).toThrow(message);
                expect(() => renderer.extract.canvas(unreadable)).toThrow(message);
            },
        );

        it('still reads 8-bit color', () =>
        {
            const target = renderer.textureGenerator.generateTexture(new Graphics().rect(0, 0, 4, 4).fill(0xff0000));
            const { pixels } = renderer.extract.pixels(target);

            expect(Array.from(pixels.slice(0, 4))).toEqual([255, 0, 0, 255]);
        });
    });
}

describeExtract('WebGL', () => getWebGLRenderer());
describeExtract('WebGPU', () => getWebGPURenderer(), describeLocalOnly);

describeLocalOnly('ExtractSystem render texture formats (WebGPU)', () =>
{
    let renderer: WebGPURenderer;

    beforeEach(async () =>
    {
        renderer = await getWebGPURenderer();
    });

    afterEach(() =>
    {
        renderer.destroy();
    });

    // One of the two 8-bit channel orders always differs from the preferred canvas format.
    const formats = ['rgba8unorm', 'bgra8unorm', 'rgba8unorm-srgb', 'bgra8unorm-srgb'] as const;

    it.each(formats)('reads a %s render texture', async (format) =>
    {
        const target = RenderTexture.create({ width: 4, height: 4, format });

        renderer.render({ container: new Graphics().rect(0, 0, 4, 4).fill(0xff0000), target });

        const { device } = renderer.gpu;

        device.pushErrorScope('validation');

        const { pixels } = renderer.extract.pixels(target);

        expect(await device.popErrorScope()).toBeNull();
        expect(Array.from(pixels.slice(0, 4))).toEqual([255, 0, 0, 255]);

        target.destroy(true);
    });

    it('extracts an external texture to a canvas using the GPU format', async () =>
    {
        const { device } = renderer.gpu;
        const resource = device.createTexture({
            size: [1, 1],
            format: 'rgba8unorm',
            usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST,
        });
        const target = new Texture({ source: new ExternalSource({ renderer, resource }) });

        device.queue.writeTexture({ texture: resource }, new Uint8Array([255, 0, 0, 255]), {}, [1, 1]);
        device.pushErrorScope('validation');

        const canvas = renderer.extract.canvas(target) as HTMLCanvasElement;
        const context = document.createElement('canvas').getContext('2d');

        context.drawImage(canvas, 0, 0);
        expect(await device.popErrorScope()).toBeNull();
        expect(Array.from(context.getImageData(0, 0, 1, 1).data)).toEqual([255, 0, 0, 255]);

        target.destroy(true);
        resource.destroy();
    });

    it('rejects a format that cannot be copied to a WebGPU canvas', () =>
    {
        const target = texture('r8unorm');

        expect(() => renderer.extract.canvas(target)).toThrow(/Cannot copy texture format 'r8unorm'/);
        expect(target.destroyed).toBe(false);
        target.destroy(true);
    });

    it.each([
        { format: 'rgba16float', sampleCount: 1, copy: true, error: /can't read rgba16float/ },
        { format: 'bgra8unorm', sampleCount: 1, copy: false, error: /non-copyable/ },
        { format: 'bgra8unorm', sampleCount: 4, copy: true, error: /multisampled/ },
    ] as const)('rejects invalid external texture %p', ({ format, sampleCount, copy, error }) =>
    {
        const usage = GPUTextureUsage.RENDER_ATTACHMENT | (copy ? GPUTextureUsage.COPY_SRC : 0);
        const resource = renderer.gpu.device.createTexture({ size: [1, 1], format, usage, sampleCount });
        const target = new Texture({ source: new ExternalSource({ renderer, resource }) });

        expect(() => renderer.extract.pixels(target)).toThrow(error);
        expect(target.destroyed).toBe(false);
        target.destroy(true);
        resource.destroy();
    });
});
