import { FillGradient } from '../FillGradient';

describe('FillGradient', () =>
{
    it('should paint its texture on a willReadFrequently canvas', () =>
    {
        // The gradient canvas is kept as the texture source and re-uploaded after a
        // GPU context restore, so it must not lose its contents with the GPU process.
        const spy = jest.spyOn(HTMLCanvasElement.prototype, 'getContext');

        try
        {
            const linear = new FillGradient({
                type: 'linear',
                colorStops: [{ offset: 0, color: 'red' }, { offset: 1, color: 'blue' }],
            });

            linear.buildGradient();

            expect(spy).toHaveBeenCalledWith('2d', { willReadFrequently: true });

            spy.mockClear();

            const radial = new FillGradient({
                type: 'radial',
                colorStops: [{ offset: 0, color: 'red' }, { offset: 1, color: 'blue' }],
            });

            radial.buildGradient();

            expect(spy).toHaveBeenCalledWith('2d', { willReadFrequently: true });
        }
        finally
        {
            spy.mockRestore();
        }
    });
});
