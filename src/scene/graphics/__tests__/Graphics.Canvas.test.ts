import '~/rendering/init';
import { FillGradient } from '../shared/fill/FillGradient';
import { Graphics } from '../shared/Graphics';
import '../init';
import { Rectangle } from '~/maths';
import { CanvasRenderer, ImageSource, Texture } from '~/rendering';
import { Container } from '~/scene';

import type { GradientType } from '../shared/fill/FillGradient';

describe('Graphics Canvas rendering', () =>
{
    it.each<GradientType>(['linear', 'radial'])('should preserve translucent %s gradient colors', async (type) =>
    {
        const renderer = new CanvasRenderer();

        await renderer.init({ width: 4, height: 4, backgroundAlpha: 0 });

        // A constant-color region isolates tinting from interpolation and edge antialiasing.
        // The transparent final stop also avoids the radial gradient's background fill.
        const gradient = new FillGradient({
            type,
            colorStops: [
                { offset: 0, color: 'rgba(32, 64, 96, 0.5)' },
                { offset: 0.8, color: 'rgba(32, 64, 96, 0.5)' },
                { offset: 1, color: 'rgba(32, 64, 96, 0)' },
            ],
        });
        const graphics = new Graphics().rect(0, 0, 4, 4).fill(gradient);

        try
        {
            renderer.render({ container: graphics });

            const context = renderer.canvas.getContext('2d') as CanvasRenderingContext2D;

            const pixel = context.getImageData(2, 2, 1, 1).data;
            const expectedRgb = [32, 64, 96];

            // Software Canvas gradient rasterization can vary by two RGB levels at half alpha.
            for (let channel = 0; channel < expectedRgb.length; channel++)
            {
                expect(Math.abs(pixel[channel] - expectedRgb[channel])).toBeLessThanOrEqual(2);
            }
            expect(pixel[3]).toBe(128);
        }
        finally
        {
            renderer.destroy();
            graphics.destroy();
            gradient.destroy();
        }
    });

    it('should preserve translucent texture fill colors', async () =>
    {
        const texCanvas = document.createElement('canvas');

        texCanvas.width = 3;
        texCanvas.height = 1;

        const texCtx = texCanvas.getContext('2d');
        const imageData = texCtx.createImageData(1, 1);

        imageData.data.set([32, 64, 96, 128]);
        texCtx.fillStyle = '#ff0000';
        texCtx.fillRect(0, 0, 3, 1);
        texCtx.putImageData(imageData, 1, 0);

        const texture = new Texture({
            source: new ImageSource({ resource: texCanvas }),
            frame: new Rectangle(1, 0, 1, 1),
        });
        const renderer = new CanvasRenderer();

        await renderer.init({ width: 2, height: 2, backgroundAlpha: 0 });

        const graphics = new Graphics().rect(0, 0, 2, 2).fill({ texture });

        try
        {
            renderer.render({ container: graphics });

            const context = renderer.canvas.getContext('2d') as CanvasRenderingContext2D;

            expect(Array.from(context.getImageData(1, 1, 1, 1).data)).toEqual([32, 64, 96, 128]);
        }
        finally
        {
            renderer.destroy();
            graphics.destroy();
            texture.destroy(true);
        }
    });

    it('should cut holes where their own transform places them', async () =>
    {
        const renderer = new CanvasRenderer();

        await renderer.init({ width: 200, height: 120, backgroundAlpha: 0 });

        const shared = new Graphics()
            .translateTransform(40, 10)
            .rect(0, 0, 110, 80)
            .fill(0xff0000)
            .circle(30, 30, 8)
            .cut();
        const reset = new Graphics()
            .translateTransform(40, 10)
            .rect(0, 0, 110, 80)
            .fill(0xff0000)
            .resetTransform()
            .circle(70, 40, 8)
            .cut();

        try
        {
            const context = renderer.canvas.getContext('2d') as CanvasRenderingContext2D;
            const alpha = (x: number, y: number) => context.getImageData(x, y, 1, 1).data[3];

            for (const graphics of [shared, reset])
            {
                renderer.render({ container: graphics });

                expect(alpha(70, 40)).toBe(0);
                expect(alpha(110, 50)).toBe(255);
            }
        }
        finally
        {
            renderer.destroy();
            shared.destroy();
            reset.destroy();
        }
    });

    it('should cut holes in a Canvas mask where their own transform places them', async () =>
    {
        const renderer = new CanvasRenderer();

        await renderer.init({ width: 200, height: 120, backgroundAlpha: 0 });

        const mask = new Graphics()
            .translateTransform(40, 10)
            .rect(0, 0, 110, 80)
            .fill(0xffffff)
            .resetTransform()
            .circle(70, 40, 8)
            .cut();
        const content = new Graphics()
            .rect(0, 0, 200, 120)
            .fill(0xff0000);
        const scene = new Container();

        content.mask = mask;
        scene.addChild(content, mask);

        try
        {
            const context = renderer.canvas.getContext('2d') as CanvasRenderingContext2D;
            const alpha = (x: number, y: number) => context.getImageData(x, y, 1, 1).data[3];

            renderer.render({ container: mask });
            renderer.render({ container: scene });

            expect(alpha(70, 40)).toBe(0);
            expect(alpha(110, 50)).toBe(255);
            expect(alpha(20, 20)).toBe(0);
        }
        finally
        {
            renderer.destroy();
            scene.destroy({ children: true });
        }
    });
});
