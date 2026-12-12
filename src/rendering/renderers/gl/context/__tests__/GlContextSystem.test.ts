import { getWebGLRenderer } from '@test-utils';

function createCanvas(width: number, height: number): HTMLCanvasElement
{
    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;

    return canvas;
}

describe('GlContextSystem', () =>
{
    describe('ensureCanvasSize', () =>
    {
        it('should grow the multiView canvas to fit views that do not contain each other', async () =>
        {
            const renderer = await getWebGLRenderer({ multiView: true });
            const { context } = renderer;

            const wide = createCanvas(800, 300);
            const tall = createCanvas(300, 800);

            context.ensureCanvasSize(wide);

            expect(context.canvas.width).toBe(800);
            expect(context.canvas.height).toBe(300);

            context.ensureCanvasSize(tall);

            expect(context.canvas.width).toBe(800);
            expect(context.canvas.height).toBe(800);

            context.ensureCanvasSize(wide);

            expect(context.canvas.width).toBe(800);
            expect(context.canvas.height).toBe(800);

            renderer.destroy();
        });

        it('should not resize the multiView canvas for a view that already fits', async () =>
        {
            const renderer = await getWebGLRenderer({ multiView: true });
            const { context } = renderer;

            context.ensureCanvasSize(createCanvas(800, 800));
            context.ensureCanvasSize(createCanvas(400, 200));

            expect(context.canvas.width).toBe(800);
            expect(context.canvas.height).toBe(800);

            renderer.destroy();
        });
    });
});
