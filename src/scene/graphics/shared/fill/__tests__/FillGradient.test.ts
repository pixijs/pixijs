import { FillGradient } from '../FillGradient';

describe('FillGradient', () =>
{
    it('should create linear gradient canvases with willReadFrequently: true', () =>
    {
        const getContextSpy = jest.spyOn(HTMLCanvasElement.prototype, 'getContext');
        const gradient = new FillGradient({
            type: 'linear',
            start: { x: 0, y: 0 },
            end: { x: 1, y: 0 },
            colorStops: [
                { offset: 0, color: 'red' },
                { offset: 1, color: 'blue' },
            ],
        });

        gradient.buildGradient();

        expect(getContextSpy).toHaveBeenCalledWith('2d', { willReadFrequently: true });

        getContextSpy.mockRestore();
        gradient.destroy();
    });

    it('should create radial gradient canvases with willReadFrequently: true', () =>
    {
        const getContextSpy = jest.spyOn(HTMLCanvasElement.prototype, 'getContext');
        const gradient = new FillGradient({
            type: 'radial',
            center: { x: 0.5, y: 0.5 },
            innerRadius: 0,
            outerCenter: { x: 0.5, y: 0.5 },
            outerRadius: 0.5,
            colorStops: [
                { offset: 0, color: 'yellow' },
                { offset: 1, color: 'green' },
            ],
        });

        gradient.buildGradient();

        expect(getContextSpy).toHaveBeenCalledWith('2d', { willReadFrequently: true });

        getContextSpy.mockRestore();
        gradient.destroy();
    });
});
