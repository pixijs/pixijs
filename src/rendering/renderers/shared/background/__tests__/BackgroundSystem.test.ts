import { BackgroundSystem } from '../BackgroundSystem';

describe('BackgroundSystem', () =>
{
    it('should set alpha correctly from backgroundAlpha', async () =>
    {
        const backgroundSystem = new BackgroundSystem();

        backgroundSystem.init({
            backgroundColor: 'red',
            backgroundAlpha: 0.5,
            clearBeforeRender: true
        });

        expect(backgroundSystem.alpha).toEqual(0.5);
        expect(backgroundSystem.colorRgba).toEqual([1, 0, 0, 0.5]);

        backgroundSystem.alpha = 1;

        expect(backgroundSystem.alpha).toEqual(1);
        expect(backgroundSystem.colorRgba).toEqual([1, 0, 0, 1]);
    });

    it('should premultiply the clear color by its alpha', async () =>
    {
        const backgroundSystem = new BackgroundSystem();

        backgroundSystem.init({
            backgroundColor: 0xff00ff,
            backgroundAlpha: 0,
            clearBeforeRender: true
        });

        expect(backgroundSystem.colorRgba).toEqual([1, 0, 1, 0]);
        expect(backgroundSystem.clearColorRgba).toEqual([0, 0, 0, 0]);

        backgroundSystem.alpha = 0.5;

        expect(backgroundSystem.clearColorRgba).toEqual([0.5, 0, 0.5, 0.5]);
    });

    it('should not premultiply the clear color for a straight alpha view', async () =>
    {
        const backgroundSystem = new BackgroundSystem();

        backgroundSystem.init({
            backgroundColor: 0xff00ff,
            backgroundAlpha: 0.5,
            clearBeforeRender: true
        });
        backgroundSystem.premultipliedAlpha = false;

        expect(backgroundSystem.clearColorRgba).toEqual([1, 0, 1, 0.5]);
    });
});
