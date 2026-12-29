import '~/environment-browser/browserAll';
import { Container } from '../container/Container';
import { RenderContainer } from '../container/RenderContainer';
import { Graphics } from '../graphics/shared/Graphics';
import { Mesh } from '../mesh/shared/Mesh';
import { Particle } from '../particle-container/shared/Particle';
import { ParticleContainer } from '../particle-container/shared/ParticleContainer';
import { Sprite } from '../sprite/Sprite';
import { TilingSprite } from '../sprite-tiling/TilingSprite';
import { QuadGeometry } from '../sprite-tiling/utils/QuadGeometry';
import { Text } from '../text/Text';
import { HTMLText } from '../text-html/HTMLText';
import { describeLocalOnly, getTexture, getWebGLRenderer, getWebGPURenderer } from '@test-utils';
import { Application } from '~/app';
import { AlphaFilter } from '~/filters';
import { Matrix, Rectangle } from '~/maths';
import {
    CanvasRenderer,
    compileHighShaderGlProgram,
    compileHighShaderGpuProgram,
    localUniformBit,
    localUniformBitGl,
    RendererType,
    RenderTexture,
    roundPixelsBit,
    roundPixelsBitGl,
    Shader,
    Texture,
    WebGLRenderer,
} from '~/rendering';

import type { GlGraphicsAdaptor } from '../graphics/gl/GlGraphicsAdaptor';
import type { Renderer, RendererOptions } from '~/rendering';

describe('Round Pixels', () =>
{
    it('Round pixels should set correctly when passed as an option', async () =>
    {
        const app = new Application();

        await app.init({
            roundPixels: true,
        });

        expect(app.renderer['_roundPixels']).toBe(1);
        expect(app.renderer.roundPixels).toBe(true);
    });

    it('Round pixels should set correctly when passed as an option to the renderer', async () =>
    {
        const renderer = new WebGLRenderer();

        await renderer.init({
            roundPixels: true,
        });

        expect(renderer.roundPixels).toBe(true);
        expect(renderer._roundPixels).toBe(1);

        const renderer2 = new WebGLRenderer();

        await renderer2.init({
            roundPixels: false,
        });

        expect(renderer2.roundPixels).toBe(false);
        expect(renderer2._roundPixels).toBe(0);
    });

    it('Round pixels correctly on a sprite', async () =>
    {
        const sprite = new Sprite();

        expect(sprite._roundPixels).toBe(0);

        sprite.roundPixels = true;

        expect(sprite._roundPixels).toBe(1);
    });

    it('Round pixels correctly on a mesh', async () =>
    {
        const mesh = new Mesh({
            geometry: new QuadGeometry(),
        });

        expect(mesh._roundPixels).toBe(0);

        mesh.roundPixels = true;

        expect(mesh._roundPixels).toBe(1);
    });

    it('Round pixels correctly on a graphics', async () =>
    {
        const graphics = new Graphics();

        expect(graphics._roundPixels).toBe(0);

        graphics.roundPixels = true;

        expect(graphics._roundPixels).toBe(1);
    });

    it('Round pixels correctly on a TilingSprite', async () =>
    {
        const tilingSprite = new TilingSprite();

        expect(tilingSprite._roundPixels).toBe(0);

        tilingSprite.roundPixels = true;

        expect(tilingSprite._roundPixels).toBe(1);
    });

    it('renderer round pixels should override batched items round pixels if false', async () =>
    {
        const renderer = new WebGLRenderer();

        await renderer.init({
            roundPixels: true,
        });

        const sprite = new Sprite();
        const tilingSprite = new TilingSprite();
        const graphics = new Graphics().rect(0, 0, 100, 100).fill('red');

        const mesh = new Mesh({
            geometry: new QuadGeometry(),
        });

        const container = new Container();

        container.addChild(tilingSprite, graphics, mesh, sprite);

        renderer.render(container);

        const batchableSprite = renderer.renderPipes.sprite['_getGpuSprite'](sprite);

        expect(batchableSprite.roundPixels).toBe(1);

        const batchableGraphics = renderer.renderPipes.graphics['_getGpuDataForRenderable'](graphics).batches;

        expect(batchableGraphics[0].roundPixels).toBe(1);

        const batchableMesh = renderer.renderPipes.mesh['_getBatchableMesh'](mesh);

        expect(batchableMesh.roundPixels).toBe(1);

        const batchableTilingSprite = renderer.renderPipes.tilingSprite['_getTilingSpriteData'](tilingSprite).batchableMesh;

        expect(batchableTilingSprite.roundPixels).toBe(1);
    });

    it('renderer round pixels should override text items round pixels if false', async () =>
    {
        const renderer = new WebGLRenderer();

        await renderer.init({
            roundPixels: true,
        });

        const text = new Text({ text: 'hello world' });
        const textHTML = new HTMLText({
            text: 'hello world',
        });

        const batchableTextData = renderer.renderPipes.text['_getGpuText'](text);

        expect(batchableTextData.roundPixels).toBe(1);

        const batchableTextHTMLData = renderer.renderPipes.htmlText['_getGpuText'](textHTML);

        expect(batchableTextHTMLData.roundPixels).toBe(1);
    });

    it('renderer round pixels should override non batched items round pixels if false', async () =>
    {
        const renderer = new WebGLRenderer();

        await renderer.init({
            roundPixels: true,
        });

        const nonBatchableTexture = new Texture({
            frame: new Rectangle(0, 0, 0.5, 0.5),
            source: Texture.WHITE.source,
        });

        const tilingSprite = new TilingSprite({
            texture: nonBatchableTexture
        });

        const graphics = new Graphics().rect(0, 0, 100, 100).fill('red');

        graphics.context.batchMode = 'no-batch';

        const container = new Container();

        container.addChild(tilingSprite, graphics);

        renderer.render(container);

        // this is a brutal line, but we want to dig in and see that the uniform was set correctly!
        // eslint-disable-next-line max-len
        expect((renderer.renderPipes.graphics['_adaptor'] as GlGraphicsAdaptor)['shader'].resources.localUniforms.uniforms.uRound).toBe(1);

        const renderData = renderer.renderPipes.tilingSprite['_getTilingSpriteData'](tilingSprite);

        // this test covers mesh and tiling sprite (as mesh is used under the hood)
        expect(renderData.shader.resources.localUniforms.uniforms.uRound).toBe(1);
    });

    it('round pixels should round anchor offset (dx, dy) passed to canvas drawImage', async () =>
    {
        const renderer = new CanvasRenderer();

        await renderer.init({
            width: 200,
            height: 200,
            roundPixels: true,
        });

        const texture = getTexture({ width: 7, height: 7 });
        const sprite = new Sprite({ texture });

        sprite.anchor.set(0.3, 0.3);
        sprite.x = 10.5;
        sprite.y = 10.5;

        const container = new Container();

        container.addChild(sprite);

        const ctx = renderer.canvas.getContext('2d') as CanvasRenderingContext2D;
        const drawImageSpy = jest.spyOn(ctx, 'drawImage');

        renderer.render({ container });

        // drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) — dx=index 5, dy=index 6
        expect(drawImageSpy).toHaveBeenCalled();

        const call = drawImageSpy.mock.calls[0] as number[];
        const dx = call[5];
        const dy = call[6];

        // Without fix: dx = dy = -2.1 → fails; after fix: dx = dy = -2 → passes
        expect(Number.isInteger(dx)).toBe(true);
        expect(Number.isInteger(dy)).toBe(true);

        renderer.destroy();
    });
});

type CreateRenderer = (options: Partial<RendererOptions>) => Promise<Renderer>;
type CreateView = (x: number, y: number) => Container;

const COUNT = 60;
const SIZE = 9;
const WIDTH = 800;
const HEIGHT = 600;

// Every quad has columns and rows of its own, so its box can be read back without the others in it.
const cellX = (i: number) => 5 + (i * 13);
const cellY = (i: number) => 5 + (i * 9);

/**
 * The box each quad is drawn at, as `x,y,width,height` relative to its cell.
 * @param pixels - the pixels of the target
 * @param width - the width of the target
 */
function readBoxes(pixels: Uint8ClampedArray, width: number): string[]
{
    return Array.from({ length: COUNT }, (_, i) =>
    {
        let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];

        for (let y = cellY(i) - 4; y < cellY(i) + SIZE + 4; y++)
        {
            for (let x = cellX(i) - 2; x < cellX(i) + SIZE + 2; x++)
            {
                if (pixels[(((y * width) + x) * 4) + 3] === 0) continue;

                minX = Math.min(minX, x);
                minY = Math.min(minY, y);
                maxX = Math.max(maxX, x);
                maxY = Math.max(maxY, y);
            }
        }

        return `${minX - cellX(i)},${minY - cellY(i)},${maxX - minX + 1},${maxY - minY + 1}`;
    });
}

function readScreen(renderer: Renderer, container: Container): string[]
{
    renderer.render({ container });

    const canvas = document.createElement('canvas');

    canvas.width = renderer.canvas.width;
    canvas.height = renderer.canvas.height;

    const context = canvas.getContext('2d');

    context.drawImage(renderer.canvas as HTMLCanvasElement, 0, 0);

    return readBoxes(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width);
}

function readTexture(renderer: Renderer, container: Container): string[]
{
    const target = RenderTexture.create({ width: WIDTH, height: HEIGHT });

    try
    {
        renderer.render({ container, target });

        const { pixels, width } = renderer.extract.pixels(target);

        return readBoxes(pixels, width);
    }
    finally
    {
        target.destroy(true);
    }
}

function createRow(createView: CreateView, offset = 0.5): Container
{
    const row = new Container();

    for (let i = 0; i < COUNT; i++)
    {
        row.addChild(createView(cellX(i) + offset, cellY(i) + offset));
    }

    return row;
}

const createSprite: CreateView = (x, y) =>
{
    const sprite = new Sprite({ texture: Texture.WHITE, x, y });

    sprite.setSize(SIZE);

    return sprite;
};

const createGraphics: CreateView = (x, y) =>
{
    const graphics = new Graphics({ x, y }).rect(0, 0, SIZE, SIZE).fill('white');

    graphics.context.batchMode = 'no-batch';

    return graphics;
};

// the textures created by a test, destroyed after it
const textures: Texture[] = [];

function createTilingSprites(): Container
{
    const base = getTexture();
    // a frame that is not the whole source can't be batched
    const texture = new Texture({ source: base.source, frame: new Rectangle(0, 0, 10, 10) });

    textures.push(texture, base);

    return createRow((x, y) => new TilingSprite({ texture, width: SIZE, height: SIZE, x, y }));
}

function createParticles(offset = 0.5): ParticleContainer
{
    const particles = new ParticleContainer({ texture: Texture.WHITE });

    for (let i = 0; i < COUNT; i++)
    {
        particles.addParticle(new Particle({
            texture: Texture.WHITE,
            x: cellX(i) + offset,
            y: cellY(i) + offset,
            scaleX: SIZE / Texture.WHITE.width,
            scaleY: SIZE / Texture.WHITE.height,
        }));
    }

    return particles;
}

/** A custom shader that rounds its projected position with `roundPixels`, as shaders outside of PixiJS do. */
function createCustomShader(): Shader
{
    const fragmentGl = { header: '', main: 'outColor = vec4(1.0);' };
    const fragment = { header: '', main: 'outColor = vec4<f32>(1.0);' };

    return new Shader({
        glProgram: compileHighShaderGlProgram({
            name: 'custom-round-pixels',
            bits: [
                {
                    ...localUniformBitGl,
                    vertex: {
                        ...localUniformBitGl.vertex,
                        end: 'if(uRound == 1.) { gl_Position.xy = roundPixels(gl_Position.xy, uResolution); }',
                    },
                    fragment: fragmentGl,
                },
                roundPixelsBitGl,
            ],
        }),
        gpuProgram: compileHighShaderGpuProgram({
            name: 'custom-round-pixels',
            bits: [
                {
                    ...localUniformBit,
                    vertex: {
                        ...localUniformBit.vertex,
                        end: `if(localUniforms.uRound == 1)
                        {
                            vPosition = vec4(roundPixels(vPosition.xy, globalUniforms.uResolution), vPosition.zw);
                        }`,
                    },
                    fragment,
                },
                roundPixelsBit,
            ],
        }),
        resources: {},
    });
}

/**
 * Renders a view with the projection of the target multiplied by a matrix.
 * @param renderer - the renderer
 * @param matrix - the matrix to append to the projection
 * @param view - the view to render
 */
function withProjection(renderer: Renderer, matrix: Matrix, view: Container): Container
{
    const stage = new Container();

    stage.addChild(
        new RenderContainer(() => renderer.globalUniforms.push({
            projectionMatrix: renderer.renderTarget.projectionMatrix.clone().append(matrix),
        })),
        view,
        new RenderContainer(() => renderer.globalUniforms.pop()),
    );

    return stage;
}

function roundPixelsSuite(createRenderer: CreateRenderer)
{
    // half a pixel goes right and down, and the size stays the same
    const rounded = Array.from({ length: COUNT }, () => `1,1,${SIZE},${SIZE}`);
    // rounding the projected position sends half a pixel up where the projection flips y, as it does on the screen
    const roundedUp = rounded.map(() => `1,0,${SIZE},${SIZE}`);
    const options = { width: WIDTH, height: HEIGHT, roundPixels: true, backgroundAlpha: 0, antialias: false };

    let renderer: Renderer;

    afterEach(() =>
    {
        textures.forEach((texture) => texture.destroy(texture.label === 'defaultTexture'));
        textures.length = 0;
        renderer?.destroy();
        renderer = null;
    });

    it.each([1, 1.25, 1.5, 2, 2.625, 3])('should keep the size of a sprite at resolution %d', async (resolution) =>
    {
        renderer = await createRenderer({ ...options, resolution });

        // the row is laid out in the pixels of the screen
        const row = createRow(createSprite);

        row.scale.set(1 / resolution);

        expect(readScreen(renderer, row)).toEqual(rounded);
    });

    it.each([
        ['an unbatched Graphics', () => createRow(createGraphics)],
        ['an unbatched TilingSprite', () => createTilingSprites()],
        ['a particle', () => createParticles()],
    ])('should keep the size of %s', async (_name, createStage) =>
    {
        renderer = await createRenderer(options);

        const stage = createStage();

        expect(readScreen(renderer, stage)).toEqual(rounded);
        expect(readTexture(renderer, stage)).toEqual(rounded);
    });

    it('should round the same way in a render texture', async () =>
    {
        renderer = await createRenderer(options);

        expect(readTexture(renderer, createRow(createSprite))).toEqual(rounded);
    });

    it('should count the offset of a render group', async () =>
    {
        renderer = await createRenderer(options);

        const stage = new Container();
        const group = new Container({ isRenderGroup: true, x: 0.25, y: 0.25 });

        group.addChild(createRow(createSprite, 0.25));
        stage.addChild(group);

        expect(readScreen(renderer, stage)).toEqual(rounded);
    });

    it.each([
        ['sprite', () => createRow(createSprite)],
        ['particle', () => createParticles()],
    ])('should count the offset of a filter around a %s', async (_name, createStage) =>
    {
        renderer = await createRenderer({ ...options, width: 1100, height: 1100 });

        const stage = new Container();
        const filtered = createStage();

        // the area fills its pooled texture, whose size is a power of two
        filtered.filters = [new AlphaFilter({ alpha: 1 })];
        filtered.filterArea = new Rectangle(3, 1, 1024, 1024);
        stage.addChild(filtered);

        expect(readScreen(renderer, stage)).toEqual(rounded);
    });

    it('should count a translation of the projection', async () =>
    {
        renderer = await createRenderer(options);

        const translation = new Matrix(1, 0, 0, 1, 0.25, 0.25);

        expect(readScreen(renderer, withProjection(renderer, translation, createRow(createSprite, 0.25)))).toEqual(rounded);
    });

    it.each([
        // nothing on the diagonal, while the cosine of a computed quarter turn is not exactly 0
        ['an exact quarter turn', new Matrix(0, 1, -1, 0, WIDTH, 0)],
        ['a computed quarter turn', new Matrix().rotate(Math.PI / 2).translate(WIDTH, 0)],
        ['a horizontal skew', new Matrix(1, 0, 0.5, 1, 0, 0)],
        ['a vertical skew', new Matrix(1, 0.5, 0, 1, 0, 0)],
    ])('should round sprites and particles the same way when the projection has %s', async (_name, matrix) =>
    {
        renderer = await createRenderer(options);

        for (const view of [createRow(createSprite), createParticles()])
        {
            // undone in the scene, so the quads end up where they are without the matrix
            view.setFromMatrix(matrix.clone().invert());

            expect(readScreen(renderer, withProjection(renderer, matrix, view))).toEqual(roundedUp);
        }
    });

    it('should support custom shaders that round the projected position', async () =>
    {
        renderer = await createRenderer(options);

        const shader = createCustomShader();
        const row = createRow((x, y) =>
        {
            const mesh = new Mesh({ geometry: new QuadGeometry(), shader, x, y });

            mesh.geometry.positions = new Float32Array([0, 0, SIZE, 0, SIZE, SIZE, 0, SIZE]);

            return mesh;
        });

        expect(readScreen(renderer, row)).toEqual(roundedUp);
        // WebGPU flips y in a render texture too
        expect(readTexture(renderer, row)).toEqual(renderer.type === RendererType.WEBGPU ? roundedUp : rounded);
    });
}

describe('Round Pixels at half a pixel', () =>
{
    roundPixelsSuite((options) => getWebGLRenderer(options));
});

describeLocalOnly('Round Pixels at half a pixel with WebGPU', () =>
{
    roundPixelsSuite((options) => getWebGPURenderer(options));
});
