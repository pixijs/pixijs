import { getApp, getWebGLRenderer } from '@test-utils';

function createCanvas(width = 16, height = 16)
{
    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;

    return canvas;
}

// without multiView, WebGL binds an added canvas to the main canvas's default framebuffer, so its
// renders would clear and draw over the main canvas while the added canvas stays blank
describe('addView on WebGL without multiView', () =>
{
    it('throws from renderer.addView and registers nothing', async () =>
    {
        const renderer = await getWebGLRenderer({ width: 16, height: 16 });

        expect(() => renderer.addView({ canvas: createCanvas() })).toThrow('multiView: true');
        expect(renderer.views.length).toBe(1);

        renderer.destroy();
    });

    it('throws from app.addView and leaves the application with only its primary view', async () =>
    {
        const app = await getApp({ width: 16, height: 16 });

        expect(() => app.addView({ canvas: createCanvas() })).toThrow('multiView: true');
        expect(app.views.length).toBe(1);
        expect(app.renderer.views.length).toBe(1);

        app.destroy();
    });
});
