import { Container } from '../../../container/Container';
import { FillGradient } from '../../../graphics/shared/fill/FillGradient';
import { FillPattern } from '../../../graphics/shared/fill/FillPattern';
import { Text } from '../../Text';
import { describeLocalOnly, getWebGPURenderer } from '@test-utils';
import { DOMAdapter } from '~/environment';
import { BlurFilter } from '~/filters';
import { Matrix } from '~/maths';
import { Texture, TextureSource } from '~/rendering';

import type { WebGPURenderer } from '~/rendering';

describeLocalOnly('GpuTextUploadBatch', () =>
{
    let renderer: WebGPURenderer;
    let stage: Container;

    beforeEach(async () =>
    {
        renderer = await getWebGPURenderer({ width: 64, height: 64 });
        stage = new Container();
        renderer.gpu.device.pushErrorScope('validation');
    });

    afterEach(async () =>
    {
        const error = await renderer.gpu.device.popErrorScope();

        stage.destroy({ children: true });
        renderer.destroy();

        expect(error).toBeNull();
    });

    function addTexts(count: number): Text[]
    {
        return Array.from({ length: count }, (_, i) => stage.addChild(new Text({
            text: `Text ${i}`,
            // three canvas heights, so the rows of the staging canvas are not all the same
            style: { fontSize: [12, 24, 48][i % 3], fill: i % 2 ? 'white' : 'rgba(90, 140, 40, 0.5)' },
        })));
    }

    // a canvas readback, as in `texture.getPixels`, does not always round the same way
    async function readTexture({ source }: Texture): Promise<Uint8Array>
    {
        const { device } = renderer.gpu;
        const { pixelWidth: width, pixelHeight: height } = source;
        const bytesPerRow = Math.ceil(width * 4 / 256) * 256;
        const buffer = device.createBuffer({
            size: bytesPerRow * height,
            usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        });
        const commandEncoder = device.createCommandEncoder();

        commandEncoder.copyTextureToBuffer(
            { texture: renderer.texture.getGpuSource(source) },
            { buffer, bytesPerRow },
            { width, height },
        );
        device.queue.submit([commandEncoder.finish()]);
        await buffer.mapAsync(GPUMapMode.READ);

        return new Uint8Array(buffer.getMappedRange());
    }

    function readDrawnTextures(texts: Text[]): Promise<Uint8Array[]>
    {
        return Promise.all(texts.map((text) => readTexture(text._gpuData[renderer.uid].texture)));
    }

    function readSeparateUploads(texts: Text[]): Promise<Uint8Array[]>
    {
        return Promise.all(texts.map(({ text, style }) =>
            readTexture(renderer.canvasText.getTexture({ text, style, resolution: 1 }))));
    }

    // `toEqual` needs minutes to print the difference between this many pixels
    function countDifferent(actual: Uint8Array[], expected: Uint8Array[]): number
    {
        return actual.filter((pixels, i) => Buffer.compare(pixels, expected[i]) !== 0).length;
    }

    it('should upload all texts of a frame with one canvas copy', () =>
    {
        const copy = jest.spyOn(renderer.gpu.device.queue, 'copyExternalImageToTexture');

        addTexts(20);
        renderer.render(stage);

        expect(copy).toHaveBeenCalledTimes(1);
    });

    it('should upload each text on its own outside Chromium', async () =>
    {
        const { gpu } = navigator;
        const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:150.0) Gecko/20100101 Firefox/150.0';
        const getNavigator = jest.spyOn(DOMAdapter.get(), 'getNavigator').mockReturnValue({ userAgent, gpu });
        const other = await getWebGPURenderer();
        const copy = jest.spyOn(other.gpu.device.queue, 'copyExternalImageToTexture');

        getNavigator.mockRestore();
        addTexts(20);
        other.render(stage);

        expect(copy).toHaveBeenCalledTimes(20);

        other.destroy();
    });

    // 1 and 2 texts skip the staging canvas, 300 need it more than once
    it.each([1, 2, 3, 300])('should give each of %i texts the pixels of a separate upload', async (count) =>
    {
        const texts = addTexts(count);

        renderer.render(stage);

        const drawn = await readDrawnTextures(texts);

        expect(drawn.every((pixels) => pixels.some((value) => value > 0))).toBe(true);
        expect(countDifferent(drawn, await readSeparateUploads(texts))).toBe(0);
    });

    it('should clear what a reused texture held before', async () =>
    {
        const texts = addTexts(6);

        texts.forEach((text) => { text.text = 'WWW'; });
        renderer.render(stage);
        texts.forEach((text, i) => { text.text = `${i}`; });
        renderer.render(stage);

        const drawn = await readDrawnTextures(texts);

        expect(countDifferent(drawn, await readSeparateUploads(texts))).toBe(0);
    });

    it('should not overwrite a later upload to the same texture', async () =>
    {
        const [text] = addTexts(1);
        const options = { text: text.text, style: { fontSize: 12, fill: 'white' }, resolution: 1 };
        const group = stage.addChild(new Container({ isRenderGroup: true }));
        let first: Texture;
        let later: Texture;

        group.onRender = () =>
        {
            first = text._gpuData[renderer.uid].texture;
            text.destroy();
            later = renderer.canvasText.getTexture(options);
        };
        renderer.render(stage);

        const separate = renderer.canvasText.getTexture(options);

        expect(later).toBe(first);
        expect(countDifferent([await readTexture(later)], [await readTexture(separate)])).toBe(0);
    });

    it('should upload before a callback can read the texture', async () =>
    {
        const texts = addTexts(3);
        const group = stage.addChild(new Container({ isRenderGroup: true }));
        let pixels: Promise<Uint8Array>;

        group.onRender = () => { pixels = readTexture(renderer.canvasText.getManagedTexture(texts[0])); };
        renderer.render(stage);

        expect(countDifferent([await pixels], await readSeparateUploads(texts))).toBe(0);
    });

    it('should upload before a filter of a text can read the texture', async () =>
    {
        const texts = addTexts(3);
        const filter = new BlurFilter();
        const apply = filter.apply.bind(filter);
        let pixels: Promise<Uint8Array>;

        filter.apply = (...args) =>
        {
            pixels = readTexture(renderer.canvasText.getManagedTexture(texts[0]));
            apply(...args);
        };
        stage.addChild(new Text({ text: 'Filter', style: { filters: [filter] } }));
        renderer.render(stage);

        expect(countDifferent([await pixels], await readSeparateUploads(texts))).toBe(0);
    });

    it('should upload the texts before a text that throws', async () =>
    {
        const copy = jest.spyOn(renderer.gpu.device.queue, 'copyExternalImageToTexture');
        const image = new FillPattern(Texture.from(document.createElement('canvas')));
        const texts = addTexts(3);

        stage.addChild(new Text({ text: 'Image', style: { fill: image } }));
        copy.mockImplementationOnce(() => { throw new Error('The external image is tainted'); });

        expect(() => renderer.render(stage)).toThrow('tainted');
        expect(countDifferent(await readDrawnTextures(texts), await readSeparateUploads(texts))).toBe(0);
    });

    // an image from another site taints the canvas, and then its upload throws
    it.each([
        ['fill', (image: FillPattern) => ({ fill: image })],
        ['fill texture', ({ texture }: FillPattern) => ({ fill: { texture, matrix: new Matrix() } })],
        ['tag style', (image: FillPattern) => ({ tagStyles: { b: { fill: image } } })],
    ])('should upload a text with an image as %s on its own', (_, getStyle) =>
    {
        const copy = jest.spyOn(renderer.gpu.device.queue, 'copyExternalImageToTexture');
        const image = new FillPattern(Texture.from(document.createElement('canvas')));

        addTexts(3);
        stage.addChild(new Text({ text: '<b>Image</b>', style: getStyle(image) }));
        renderer.render(stage);

        expect(copy).toHaveBeenCalledTimes(2);
    });

    it('should use the batch again after a text with an image', () =>
    {
        const copy = jest.spyOn(renderer.gpu.device.queue, 'copyExternalImageToTexture');
        const image = new FillPattern(Texture.from(document.createElement('canvas')));

        stage.addChild(new Text({ text: '0', style: { fill: image, fontSize: 12 } }));
        renderer.render(stage);
        copy.mockClear();
        addTexts(3);
        renderer.render(stage);

        expect(copy).toHaveBeenCalledTimes(1);
    });

    it('should upload a text with a gradient in the batch', () =>
    {
        const copy = jest.spyOn(renderer.gpu.device.queue, 'copyExternalImageToTexture');
        const colorStops = [{ offset: 0, color: 'red' }, { offset: 1, color: 'blue' }];

        addTexts(3).forEach((text) => { text.style.fill = new FillGradient({ colorStops }); });
        renderer.render(stage);

        expect(copy).toHaveBeenCalledTimes(1);
    });

    it('should upload later texts after the staging canvas was tainted', async () =>
    {
        const { queue } = renderer.gpu.device;
        const copy = queue.copyExternalImageToTexture.bind(queue);
        let tainted: unknown;

        jest.spyOn(queue, 'copyExternalImageToTexture').mockImplementation((image, ...rest) =>
        {
            tainted ??= image.source;
            if (image.source === tainted) throw new Error('The external image is tainted');

            copy(image, ...rest);
        });
        addTexts(3);
        expect(() => renderer.render(stage)).toThrow('tainted');

        stage.removeChildren();
        const texts = addTexts(4);

        renderer.render(stage);

        expect(countDifferent(await readDrawnTextures(texts), await readSeparateUploads(texts))).toBe(0);
    });

    it('should not make mipmaps for texts without mipmaps', () =>
    {
        const { autoGenerateMipmaps } = TextureSource.defaultOptions;
        const createTexture = jest.spyOn(renderer.gpu.device, 'createTexture');

        TextureSource.defaultOptions.autoGenerateMipmaps = true;
        addTexts(3).forEach((text) => { text.autoGenerateMipmaps = false; });
        renderer.render(stage);
        TextureSource.defaultOptions.autoGenerateMipmaps = autoGenerateMipmaps;

        expect(createTexture.mock.calls.filter(([{ mipLevelCount }]) => mipLevelCount > 1)).toEqual([]);
    });

    it('should not change a large text with a filter in the same frame', async () =>
    {
        // its canvas has the size of the staging canvas
        const style = { fontSize: 200, fill: 'white', filters: [new BlurFilter()] };
        const addFiltered = () => stage.addChild(new Text({ text: 'Filtered\nFiltered\nFiltered', style }));
        const alone = addFiltered();

        renderer.render(stage);

        const [expected] = await readDrawnTextures([alone]);

        alone.destroy();

        const filtered = addFiltered();

        addTexts(3);
        renderer.render(stage);

        expect(countDifferent(await readDrawnTextures([filtered]), [expected])).toBe(0);
    });
});
