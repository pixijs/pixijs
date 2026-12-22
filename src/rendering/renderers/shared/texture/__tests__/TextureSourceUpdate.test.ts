import { BufferImageSource } from '../sources/BufferImageSource';
import { CanvasSource } from '../sources/CanvasSource';
import { CubeTextureSource } from '../sources/CubeTextureSource';
import {
    describeLocalOnly,
    getWebGLRenderer,
    getWebGPURenderer,
    loseAndRestoreContext,
    loseAndRestoreDevice,
} from '@test-utils';

import type { WebGLRenderer } from '../../../gl/WebGLRenderer';
import type { WebGPURenderer } from '../../../gpu/WebGPURenderer';
import type {
    TextureShapeOptions,
    TextureSource,
    TextureSourceOptions,
    TextureUpdateOptions,
} from '../sources/TextureSource';

const SIZE = 4;
const PART = { x: 1, y: 2, width: 2, height: 1 };

/** The texels of a 4x4 layer that `PART` covers, and the whole row of them that WebGL1 sends from a buffer. */
const PART_TEXELS = [9, 10];
const PART_ROW = [8, 9, 10, 11];
const ALL_TEXELS = Array.from({ length: SIZE * SIZE }, (_, i) => i);

type Pixels = number[][];

/**
 * An RGBA colour for texel `i`, different for every texel and never `[0, 0, 0, 0]`.
 * @param i
 * @param alpha
 */
const color = (i: number, alpha = 255) => [(i * 3) + 10, 200 - (i * 3), (i * 2) + 50, alpha];

function readGlPixels(renderer: WebGLRenderer, source: TextureSource, layer: number): Uint8Array
{
    const gl = renderer.gl;
    const { target, texture } = renderer.texture.getGlSource(source);
    const framebuffer = gl.createFramebuffer();
    const pixels = new Uint8Array(source.pixelWidth * source.pixelHeight * 4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);

    if (source instanceof CubeTextureSource)
    {
        const face = gl.TEXTURE_CUBE_MAP_POSITIVE_X + layer;

        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, face, texture, 0);
    }
    else if (target === gl.TEXTURE_2D)
    {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, target, texture, 0);
    }
    else
    {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, texture, 0, layer);
    }

    gl.readPixels(0, 0, source.pixelWidth, source.pixelHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.deleteFramebuffer(framebuffer);

    expect(gl.getError()).toBe(gl.NO_ERROR);

    return pixels;
}

async function readGpuPixels(renderer: WebGPURenderer, source: TextureSource, layer: number): Promise<Uint8Array>
{
    const { pixelWidth: width, pixelHeight: height } = source;
    const device = renderer.gpu.device;
    const readBuffer = device.createBuffer({
        size: 256 * height,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();

    encoder.copyTextureToBuffer(
        { texture: renderer.texture.getGpuSource(source), origin: [0, 0, layer] },
        { buffer: readBuffer, bytesPerRow: 256 },
        [width, height]
    );
    device.queue.submit([encoder.finish()]);

    await readBuffer.mapAsync(GPUMapMode.READ);
    const padded = new Uint8Array(readBuffer.getMappedRange().slice(0));
    const pixels = new Uint8Array(width * height * 4);

    for (let y = 0; y < height; y++) pixels.set(padded.subarray(y * 256, (y * 256) + (width * 4)), y * width * 4);

    readBuffer.destroy();

    return pixels;
}

/**
 * An empty canvas and a function that fills each of its pixels with its own colour.
 * @param width
 * @param height
 */
function createCanvas(width = SIZE, height = SIZE)
{
    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    const paint = (alpha = 255) =>
    {
        const image = context.createImageData(canvas.width, canvas.height);

        for (let i = 0; i < canvas.width * canvas.height; i++) image.data.set(color(i, alpha), i * 4);

        context.putImageData(image, 0, 0);
    };

    return { canvas, paint };
}

function paintBuffer(data: Uint8Array, alpha = 255)
{
    for (let i = 0; i < data.length / 4; i++) data.set(color(i, alpha), i * 4);
}

const backends = [
    { name: 'WebGL1', getRenderer: () => getWebGLRenderer({ preferWebGLVersion: 1 }), describe },
    { name: 'WebGL2', getRenderer: () => getWebGLRenderer({ preferWebGLVersion: 2 }), describe },
    { name: 'WebGPU', getRenderer: () => getWebGPURenderer(), describe: describeLocalOnly },
];

backends.forEach(({ name, getRenderer, describe }) => describe(`updateFrame on ${name}`, () =>
{
    const isWebGL1 = name === 'WebGL1';
    // what reaches the GPU when the frame is PART
    const bufferTexels = isWebGL1 ? PART_ROW : PART_TEXELS;
    const canvasTexels = isWebGL1 ? ALL_TEXELS : PART_TEXELS;

    let renderer: WebGLRenderer | WebGPURenderer;

    beforeEach(async () =>
    {
        renderer = await getRenderer();
    });

    afterEach(() =>
    {
        renderer.destroy();
        renderer = null;
    });

    async function readTexels(source: TextureSource, layer = 0): Promise<Pixels>
    {
        renderer.texture.initSource(source);

        const pixels = 'gl' in renderer
            ? readGlPixels(renderer, source, layer)
            : await readGpuPixels(renderer, source, layer);

        return Array.from({ length: pixels.length / 4 }, (_, i) => Array.from(pixels.subarray(i * 4, (i * 4) + 4)));
    }

    /**
     * The texels that were painted, by index. Every one of them must hold its own colour.
     * @param pixels
     * @param firstTexel
     */
    function paintedTexels(pixels: Pixels, firstTexel = 0): number[]
    {
        const painted = ALL_TEXELS.filter((i) => pixels[i].some((channel) => channel !== 0));

        painted.forEach((i) => expect(pixels[i]).toEqual(color(firstTexel + i)));

        return painted;
    }

    function createBufferSource(options: Partial<TextureSourceOptions> & TextureShapeOptions = {}, layers = 1)
    {
        const data = new Uint8Array(SIZE * SIZE * layers * 4);
        const source = new BufferImageSource({
            resource: data, width: SIZE, height: SIZE, format: 'rgba8unorm', ...options
        } as ConstructorParameters<typeof BufferImageSource>[0]);

        return { data, source };
    }

    // the same texels at resolution 2: the frame stays in real pixels
    describe.each([1, 2])('at resolution %i', (resolution) =>
    {
        const size = { width: SIZE / resolution, height: SIZE / resolution, resolution };

        it('should upload only that part of a buffer', async () =>
        {
            const { data, source } = createBufferSource(size);

            renderer.texture.initSource(source);
            paintBuffer(data);
            source.updateFrame(PART);

            expect(paintedTexels(await readTexels(source))).toEqual(bufferTexels);

            source.update();

            expect(paintedTexels(await readTexels(source))).toEqual(ALL_TEXELS);
        });

        it('should upload only that part of a canvas, counting rows from its top', async () =>
        {
            const { canvas, paint } = createCanvas();
            const source = new CanvasSource({ resource: canvas, format: 'rgba8unorm', ...size });

            renderer.texture.initSource(source);
            paint();
            source.updateFrame(PART);

            expect(paintedTexels(await readTexels(source))).toEqual(canvasTexels);

            source.update();

            expect(paintedTexels(await readTexels(source))).toEqual(ALL_TEXELS);
        });
    });

    it.each(['premultiply-alpha-on-upload', 'no-premultiply-alpha'] as const)(
        'should treat alpha the same as a whole upload with %s',
        async (alphaMode) =>
        {
            const { data, source: buffer } = createBufferSource({ alphaMode });
            const { canvas, paint } = createCanvas();
            const canvasSource = new CanvasSource({ resource: canvas, format: 'rgba8unorm', alphaMode });

            renderer.texture.initSource(buffer);
            renderer.texture.initSource(canvasSource);
            paintBuffer(data, 128);
            paint(128);

            for (const source of [buffer, canvasSource])
            {
                source.updateFrame(PART);
                const part = await readTexels(source);

                source.update();
                const whole = await readTexels(source);

                expect(part[PART_TEXELS[0]]).not.toEqual([0, 0, 0, 0]);
                PART_TEXELS.forEach((i) => expect(part[i]).toEqual(whole[i]));
            }
        }
    );

    it('should keep every part when it is called several times before a draw, also next to a texel range', async () =>
    {
        const { data, source } = createBufferSource();

        renderer.texture.initSource(source);
        paintBuffer(data);
        source.updateFrame({ y: 0, height: 1 });
        source.updateFrame({ y: 2, height: 1 });
        source.update(4, 5);

        expect(paintedTexels(await readTexels(source))).toEqual([0, 1, 2, 3, 4, 8, 9, 10, 11]);
    });

    it('should upload everything the first time the texture is needed, whatever was updated before', async () =>
    {
        const { data, source } = createBufferSource();
        const { canvas, paint } = createCanvas();
        const canvasSource = new CanvasSource({ resource: canvas, format: 'rgba8unorm' });

        paintBuffer(data);
        paint();
        source.updateFrame(PART);
        canvasSource.updateFrame(PART);

        expect(paintedTexels(await readTexels(source))).toEqual(ALL_TEXELS);
        expect(paintedTexels(await readTexels(canvasSource))).toEqual(ALL_TEXELS);
    });

    it('should upload everything after the canvas changed size', async () =>
    {
        const { canvas, paint } = createCanvas(2, 2);
        const source = new CanvasSource({ resource: canvas, format: 'rgba8unorm' });

        renderer.texture.initSource(source);
        canvas.width = canvas.height = SIZE;
        paint();
        source.updateFrame(PART);

        expect(paintedTexels(await readTexels(source))).toEqual(ALL_TEXELS);
    });

    it('should bring every pixel back after a context loss', async () =>
    {
        const { data, source } = createBufferSource();
        const { canvas, paint } = createCanvas();
        const canvasSource = new CanvasSource({ resource: canvas, format: 'rgba8unorm' });

        renderer.texture.initSource(source);
        renderer.texture.initSource(canvasSource);
        paintBuffer(data);
        paint();
        source.updateFrame(PART);
        canvasSource.updateFrame(PART);

        await ('gl' in renderer ? loseAndRestoreContext(renderer) : loseAndRestoreDevice(renderer));

        expect(paintedTexels(await readTexels(source))).toEqual(ALL_TEXELS);
        expect(paintedTexels(await readTexels(canvasSource))).toEqual(ALL_TEXELS);
    });

    it('should upload nothing for a part outside the texture', async () =>
    {
        const { data, source } = createBufferSource();

        renderer.texture.initSource(source);
        paintBuffer(data);
        source.updateFrame({ x: SIZE });
        source.updateFrame({ layer: 1 });

        expect(paintedTexels(await readTexels(source))).toEqual([]);
    });

    it('should not affect the upload of the next texture', async () =>
    {
        const { source } = createBufferSource();
        const { canvas, paint } = createCanvas(2, 2);
        const data = new Uint8Array(2 * 2 * 4);

        renderer.texture.initSource(source);
        paint();
        paintBuffer(data);
        source.updateFrame(PART);

        const expected = Array.from({ length: 4 }, (_, i) => color(i));
        const buffer = new BufferImageSource({ resource: data, width: 2, height: 2, format: 'rgba8unorm' });

        expect(await readTexels(buffer)).toEqual(expected);
        expect(await readTexels(new CanvasSource({ resource: canvas, format: 'rgba8unorm' }))).toEqual(expected);
    });

    it('should update part of one cube face', async () =>
    {
        const faces = Array.from({ length: 6 }, () =>
        {
            const { canvas, paint } = createCanvas();

            return { source: new CanvasSource({ resource: canvas, format: 'rgba8unorm' }), paint };
        });
        const [right, left, top, bottom, front, back] = faces.map((face) => face.source);
        const { paint: paintTop } = faces[2];
        const source = new CubeTextureSource({ faces: { right, left, top, bottom, front, back } });

        renderer.texture.initSource(source);
        paintTop();
        top.updateFrame(PART);

        expect(paintedTexels(await readTexels(source, 2))).toEqual(canvasTexels);
        expect(paintedTexels(await readTexels(source, 3))).toEqual([]);
    });

    // WebGL1 has neither texture type
    (isWebGL1 ? describe.skip : describe)('with layers', () =>
    {
        const shapes: TextureShapeOptions[] = [{ depth: 4 }, { arrayLayerCount: 4 } as TextureShapeOptions];
        const cases: [TextureUpdateOptions, number[][]][] = [
            [{ layer: 2 }, [[], [], ALL_TEXELS, []]],
            [{ layer: 1, depth: 2 }, [[], ALL_TEXELS, ALL_TEXELS, []]],
            [{ ...PART, layer: 1, depth: 3 }, [[], PART_TEXELS, PART_TEXELS, PART_TEXELS]],
            [PART, [PART_TEXELS, [], [], []]],
        ];

        it.each(shapes.flatMap((shape) => cases.map(([part, expected]) => ({ shape, part, expected }))))(
            'should upload only $part of $shape',
            async ({ shape, part, expected }) =>
            {
                const { data, source } = createBufferSource(shape, 4);

                renderer.texture.initSource(source);
                paintBuffer(data);
                source.updateFrame(part);

                const uploaded: number[][] = [];

                for (let layer = 0; layer < 4; layer++)
                {
                    uploaded.push(paintedTexels(await readTexels(source, layer), layer * SIZE * SIZE));
                }

                expect(uploaded).toEqual(expected);
            }
        );
    });
}));
