import { Particle } from '../../shared/Particle';
import { ParticleContainer } from '../../shared/ParticleContainer';
import '../../init';
import { Matrix, Rectangle } from '~/maths';
import { CanvasRenderer, canvasUtils, Texture, TextureSource } from '~/rendering';
import { Container } from '~/scene';

import type { ICanvas } from '~/environment';

interface DrawCall
{
    transform: number[];
    globalAlpha: number;
    args: unknown[];
}

function createMockCanvas(width = 800, height = 600)
{
    let currentTransform = [1, 0, 0, 1, 0, 0];
    const transformStack: number[][] = [];
    const drawCalls: DrawCall[] = [];

    const context = {
        imageSmoothingEnabled: true,
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        fillStyle: '',
        save: jest.fn(() =>
        {
            transformStack.push([...currentTransform]);
        }),
        restore: jest.fn(() =>
        {
            currentTransform = transformStack.pop() ?? [1, 0, 0, 1, 0, 0];
        }),
        setTransform: jest.fn((a: number, b: number, c: number, d: number, e: number, f: number) =>
        {
            currentTransform = [a, b, c, d, e, f];
        }),
        resetTransform: jest.fn(() =>
        {
            currentTransform = [1, 0, 0, 1, 0, 0];
        }),
        translate: jest.fn(),
        rotate: jest.fn(),
        scale: jest.fn(),
        clearRect: jest.fn(),
        fillRect: jest.fn(),
        drawImage: jest.fn((...args: unknown[]) =>
        {
            drawCalls.push({
                transform: [...currentTransform],
                globalAlpha: context.globalAlpha,
                args,
            });
        }),
    };

    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;
    canvas.getContext = jest.fn(() => context) as unknown as typeof canvas.getContext;

    return { canvas: canvas as unknown as ICanvas, context, drawCalls };
}

function createMockTexture(width = 16, height = 16): Texture
{
    const resource = { width, height } as unknown as HTMLCanvasElement;

    return new Texture({
        source: new TextureSource({
            resource,
            width,
            height,
        }),
    });
}

describe('CanvasParticleContainerAdaptor', () =>
{
    afterEach(() =>
    {
        jest.restoreAllMocks();
    });

    it('should not double-apply parent RenderGroup transform', async () =>
    {
        const { canvas, drawCalls } = createMockCanvas(800, 600);
        const renderer = new CanvasRenderer();

        await renderer.init({ canvas, width: 800, height: 600, backgroundAlpha: 0 });

        const texture = createMockTexture();
        const stage = new Container();

        const regularParent = new Container({ x: 600, y: 300 });
        const regularParticles = new ParticleContainer({ texture });

        regularParticles.addParticle(new Particle({ texture }));
        regularParent.addChild(regularParticles);

        const renderGroupParent = new Container({ x: 600, y: 300, isRenderGroup: true });
        const groupParticles = new ParticleContainer({ texture });

        groupParticles.addParticle(new Particle({ texture }));
        renderGroupParent.addChild(groupParticles);

        stage.addChild(regularParent, renderGroupParent);
        renderer.render({ container: stage });

        expect(drawCalls).toHaveLength(2);
        expect(drawCalls[0].transform).toEqual([1, 0, 0, 1, 600, 300]);
        expect(drawCalls[1].transform).toEqual([1, 0, 0, 1, 600, 300]);

        renderer.destroy();
    });

    it('should compose nested RenderGroup transforms with scale and local offsets', async () =>
    {
        const { canvas, drawCalls } = createMockCanvas(800, 600);
        const renderer = new CanvasRenderer();

        await renderer.init({ canvas, width: 800, height: 600, backgroundAlpha: 0 });

        const texture = createMockTexture();
        const stage = new Container();
        const outer = new Container({ x: 100, y: 50, scale: 2, isRenderGroup: true });
        const inner = new Container({ x: 20, y: 10, isRenderGroup: true });
        const particles = new ParticleContainer({ texture, x: 5, y: 15 });

        particles.addParticle(new Particle({ texture }));
        inner.addChild(particles);
        outer.addChild(inner);
        stage.addChild(outer);

        renderer.render({ container: stage });

        expect(drawCalls).toHaveLength(1);
        expect(drawCalls[0].transform).toEqual([2, 0, 0, 2, 150, 100]);

        renderer.destroy();
    });

    it('should not double-apply transform when ParticleContainer itself is a RenderGroup', async () =>
    {
        const { canvas, drawCalls } = createMockCanvas(800, 600);
        const renderer = new CanvasRenderer();

        await renderer.init({ canvas, width: 800, height: 600, backgroundAlpha: 0 });

        const texture = createMockTexture();
        const stage = new Container();
        const particles = new ParticleContainer({ texture, x: 120, y: 80, isRenderGroup: true });

        particles.addParticle(new Particle({ texture }));
        stage.addChild(particles);

        renderer.render({ container: stage });

        expect(drawCalls).toHaveLength(1);
        expect(drawCalls[0].transform).toEqual([1, 0, 0, 1, 120, 80]);

        renderer.destroy();
    });

    it('should apply custom render transform without losing or duplicating container offset', async () =>
    {
        const { canvas, drawCalls } = createMockCanvas(800, 600);
        const renderer = new CanvasRenderer();

        await renderer.init({ canvas, width: 800, height: 600, backgroundAlpha: 0 });

        const texture = createMockTexture();
        const stage = new Container();
        const particles = new ParticleContainer({ texture, x: 10, y: 20 });

        particles.addParticle(new Particle({ texture }));
        stage.addChild(particles);

        renderer.render({ container: stage, transform: new Matrix().translate(50, 60) });

        expect(drawCalls).toHaveLength(1);
        expect(drawCalls[0].transform).toEqual([1, 0, 0, 1, 60, 80]);

        renderer.destroy();
    });

    it('should apply ancestor RenderGroup alpha and tint as well as container tint', async () =>
    {
        const { canvas, drawCalls } = createMockCanvas(800, 600);
        const renderer = new CanvasRenderer();

        await renderer.init({ canvas, width: 800, height: 600, backgroundAlpha: 0 });

        const tintedStub = { width: 16, height: 16 } as unknown as HTMLCanvasElement;
        const tintSpy = jest.spyOn(canvasUtils, 'getTintedCanvas').mockReturnValue(tintedStub);

        const texture = createMockTexture();
        const root = new Container({ isRenderGroup: true, alpha: 0.5, tint: 0xff8040 });
        const inner = new Container({ isRenderGroup: true });
        const particles = new ParticleContainer({ texture, alpha: 0.5 });

        particles.addParticle(new Particle({ texture, alpha: 0.5 }));
        inner.addChild(particles);
        root.addChild(inner);

        renderer.render({ container: root });

        expect(drawCalls).toHaveLength(1);
        expect(drawCalls[0].globalAlpha).toBeCloseTo(0.125, 2);
        expect(tintSpy).toHaveBeenCalledWith({ texture }, 0xff8040);

        drawCalls.length = 0;
        root.alpha = 0;
        renderer.render({ container: root });

        expect(drawCalls).toHaveLength(0);

        renderer.destroy();
    });

    it('should respect renderer roundPixels option', async () =>
    {
        const { canvas, drawCalls } = createMockCanvas(800, 600);
        const renderer = new CanvasRenderer();

        await renderer.init({ canvas, width: 800, height: 600, backgroundAlpha: 0, roundPixels: true });

        const texture = createMockTexture();
        const stage = new Container();
        const parent = new Container({ x: 10.7, y: 20.9, isRenderGroup: true });
        const particles = new ParticleContainer({ texture });

        particles.addParticle(new Particle({ texture }));
        parent.addChild(particles);
        stage.addChild(parent);

        renderer.render({ container: stage });

        expect(drawCalls).toHaveLength(1);
        expect(drawCalls[0].transform).toEqual([1, 0, 0, 1, 10, 20]);

        stage.destroy({ children: true });
        texture.destroy(true);
        renderer.destroy();
    });

    it('should multiply container and particle tints and draw tinted sub-frames from (0, 0)', async () =>
    {
        const { canvas, drawCalls } = createMockCanvas(800, 600);
        const renderer = new CanvasRenderer();

        await renderer.init({ canvas, width: 800, height: 600, backgroundAlpha: 0 });

        const tintedStub = { width: 16, height: 16 } as unknown as HTMLCanvasElement;
        const tintSpy = jest.spyOn(canvasUtils, 'getTintedCanvas').mockReturnValue(tintedStub);

        const source = new TextureSource({
            resource: { width: 64, height: 64 } as unknown as HTMLCanvasElement,
            width: 64,
            height: 64,
        });
        const subTexture = new Texture({
            source,
            frame: new Rectangle(32, 16, 16, 16),
        });

        const stage = new Container();
        const particles = new ParticleContainer({ texture: subTexture, tint: 0xff80ff });

        particles.addParticle(new Particle({ texture: subTexture, tint: 0x80ffff }));
        stage.addChild(particles);

        renderer.render({ container: stage });

        expect(tintSpy).toHaveBeenCalledWith({ texture: subTexture }, 0x8080ff);
        expect(drawCalls).toHaveLength(1);
        // drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh)
        const [drawCall] = drawCalls;

        expect(drawCall.args.slice(0, 5)).toEqual([tintedStub, 0, 0, 16, 16]);

        stage.destroy({ children: true });
        subTexture.destroy(true);
        renderer.destroy();
    });
});
