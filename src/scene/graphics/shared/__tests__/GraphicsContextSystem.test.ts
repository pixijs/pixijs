import { Sprite } from '../../../sprite/Sprite';
import { Graphics } from '../Graphics';
import { GraphicsContext } from '../GraphicsContext';
import { GraphicsContextSystem } from '../GraphicsContextSystem';
import { getWebGLRenderer } from '@test-utils';
import { Rectangle } from '~/maths';
import { Texture } from '~/rendering';

describe('GraphicsContextSystem', () =>
{
    it('should ignore inactive batches when pooled graphics data is reused', async () =>
    {
        const renderer = await getWebGLRenderer();
        const textures = Array.from({ length: (renderer.limits.maxBatchableTextures * 2) + 1 }, () =>
        {
            const canvas = document.createElement('canvas');

            canvas.width = canvas.height = 2;

            return Texture.from(canvas);
        });
        const createGraphics = (count: number) =>
        {
            const graphics = new Graphics();

            graphics.context.batchMode = 'no-batch';
            for (let i = 0; i < count; i++)
            {
                graphics.texture(textures[i], 0xffffff, i, 0, 2, 2);
            }

            return graphics;
        };
        const large = createGraphics(textures.length);

        renderer.render(large);
        large.destroy();

        const small = createGraphics(1);

        renderer.render(small);

        // A sprite reuses one of the batches no longer needed by the smaller graphics.
        const retiredTexture = textures[1];
        const sprite = new Sprite(retiredTexture);

        renderer.render(sprite);
        sprite.destroy();
        retiredTexture.destroy(true);
        small.destroy();

        const next = createGraphics(1);

        expect(() => renderer.render(next)).not.toThrow();

        next.destroy();
        renderer.destroy();
        textures.forEach((texture) =>
        {
            if (!texture.destroyed) texture.destroy(true);
        });
    });

    it('should not round a graphics that reuses the batches of a rounded one', async () =>
    {
        const renderer = await getWebGLRenderer();
        const getPixels = () =>
        {
            const graphics = new Graphics()
                .ellipse(50.3, 25.3, 40.4, 20.4)
                .fill('white')
                .ellipse(50.3, 75.3, 40.4, 20.4)
                .fill('white');

            graphics.context.batchMode = 'no-batch';

            const { pixels } = renderer.extract.pixels({ target: graphics, frame: new Rectangle(0, 0, 100, 100) });

            graphics.destroy();

            return pixels;
        };

        const expected = getPixels();
        const rounded = new Graphics({ roundPixels: true }).rect(0, 0, 10, 10).fill('white');

        renderer.render(rounded);
        // Returns two batches to the pool: the rounded one, then the one built for its context.
        // The next graphics needs two, so it reuses both.
        rounded.destroy();

        const actual = getPixels();

        expect(actual.filter((value, i) => value !== expected[i]).length).toBe(0);

        renderer.destroy();
    });

    describe('ShapeBuildCommand', () =>
    {
        it('should successfully build shapes', async () =>
        {
            const renderer = await getWebGLRenderer();
            const system = new GraphicsContextSystem(renderer);
            const context = new GraphicsContext();

            // rect
            const gpuContext = system.updateGpuContext(context);

            expect(gpuContext.batches.length).toEqual(0);
            context.rect(0, 0, 50, 50).rect(70, 70, 10, 10).fill();
            system.updateGpuContext(context);
            expect(gpuContext.batches.length).toEqual(2);
            expect(gpuContext.geometryData.vertices.length).toEqual(16); // rect 8 x 2
            context.clear();
            const checkContext = system.updateGpuContext(context);

            expect(checkContext.batches.length).toEqual(0);
            expect(checkContext).toEqual(gpuContext);

            // circle
            context.circle(30, 30, 3).fill(0x00FF00);
            system.updateGpuContext(context);
            expect(gpuContext.batches.length).toEqual(1);

            // roundRect
            context.roundRect(0, 0, 30, 30, 5).fill(0x00FF00);
            system.updateGpuContext(context);
            expect(gpuContext.batches.length).toEqual(2);
            context.roundRect(0, 0, 30, 30, 0).fill();
            system.updateGpuContext(context);
            expect(gpuContext.batches.length).toEqual(3);
            context.roundRect(50, 10, 30, 30, -100).fill();
            system.updateGpuContext(context);
            expect(gpuContext.batches.length).toEqual(4);

            // ellipse
            context.ellipse(90, 90, 12, 15).fill(0);
            system.updateGpuContext(context);
            expect(gpuContext.batches.length).toEqual(5);
        });

        it('should skip shapes correctly', async () =>
        {
            const renderer = await getWebGLRenderer();
            const system = new GraphicsContextSystem(renderer);
            const context = new GraphicsContext();

            // rect
            context.rect(0, 0, 50, 50).rect(100, 20, 0, 15).rect(4, 4, 10, -2).rect(70, 70, 10, 10)
                .fill();
            const gpuContext = system.updateGpuContext(context);

            expect(gpuContext.batches.length).toEqual(2);
            expect(gpuContext.geometryData.vertices.length).toEqual(16);

            // circle
            context.circle(30, 30, 0).fill(0x00FF00);
            system.updateGpuContext(context);
            expect(gpuContext.batches.length).toEqual(2);
            expect(gpuContext.geometryData.vertices.length).toEqual(16);
            context.circle(130, 130, -2).fill(0x00FF00);
            system.updateGpuContext(context);
            expect(gpuContext.batches.length).toEqual(2);

            // ellipse
            context.ellipse(90, 90, 0, 15).fill(0);
            system.updateGpuContext(context);
            expect(gpuContext.batches.length).toEqual(2);
            context.ellipse(90, 90, 12, -15).fill(0);
            system.updateGpuContext(context);
            expect(gpuContext.batches.length).toEqual(2);
        });

        it('should handle different batch modes', async () =>
        {
            const renderer = await getWebGLRenderer();
            const system = new GraphicsContextSystem(renderer);
            const context = new GraphicsContext();

            context.batchMode = 'batch';
            context.rect(0, 0, 50, 50).rect(70, 70, 10, 10).fill(0x000033);
            const gpuContext = system.updateGpuContext(context);

            expect(gpuContext.isBatchable).toEqual(true);
            context.dirty = true;
            context.batchMode = 'no-batch';
            system.updateGpuContext(context);
            expect(gpuContext.isBatchable).toEqual(false);
            context.dirty = true;
            context.batchMode = 'auto';
            system.updateGpuContext(context);
            expect(gpuContext.isBatchable).toEqual(true);
        });
    });
});
