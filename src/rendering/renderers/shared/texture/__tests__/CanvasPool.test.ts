import { CanvasPoolClass } from '../CanvasPool';

describe('CanvasPool', () =>
{
    let pool: CanvasPoolClass;

    beforeEach(() =>
    {
        pool = new CanvasPoolClass();
    });

    afterEach(() =>
    {
        pool.clear();
    });

    it('should round up to a power of two while no screen is registered', () =>
    {
        const { canvas } = pool.getOptimalCanvasAndContext(1280, 300);

        expect(canvas.width).toBe(2048);
        expect(canvas.height).toBe(512);
    });

    it('should cap each axis to the screen when the request fits', () =>
    {
        pool.setScreenSize(1, 1280, 720);

        const { canvas } = pool.getOptimalCanvasAndContext(1280, 300);

        expect(canvas.width).toBe(1280);
        expect(canvas.height).toBe(512);
    });

    it('should report the size a request would get without taking a canvas', () =>
    {
        pool.setScreenSize(1, 1280, 720);

        const size = pool.getOptimalSize(1280, 300);

        expect(size).toEqual({ width: 1280, height: 512 });
        expect(pool.getOptimalSize(640, 150, 2)).toEqual({ width: 1280, height: 512 });

        const { canvas } = pool.getOptimalCanvasAndContext(1280, 300);

        expect(canvas.width).toBe(size.width);
        expect(canvas.height).toBe(size.height);
    });

    it('should never cap upwards', () =>
    {
        pool.setScreenSize(1, 1280, 720);

        const { canvas } = pool.getOptimalCanvasAndContext(1300, 300);

        expect(canvas.width).toBe(2048);
        expect(canvas.height).toBe(512);
    });

    it('should use physical pixels when the resolution is not 1', () =>
    {
        pool.setScreenSize(1, 1280, 720);

        const { canvas } = pool.getOptimalCanvasAndContext(640, 360, 2);

        expect(canvas.width).toBe(1280);
        expect(canvas.height).toBe(720);
    });

    it('should pick the smallest screen the request fits in when several are registered', () =>
    {
        pool.setScreenSize(1, 1280, 720);
        pool.setScreenSize(2, 800, 600);

        const large = pool.getOptimalCanvasAndContext(1280, 720);
        const small = pool.getOptimalCanvasAndContext(800, 600);
        const fits = pool.getOptimalCanvasAndContext(700, 500);

        expect([large.canvas.width, large.canvas.height]).toEqual([1280, 720]);
        expect([small.canvas.width, small.canvas.height]).toEqual([800, 600]);
        // 700 fits in the 800 wide screen, 500 fits in both screens but 512 is smaller than either
        expect([fits.canvas.width, fits.canvas.height]).toEqual([800, 512]);
    });

    it('should keep capped and power-of-two requests in separate buckets', () =>
    {
        pool.setScreenSize(1, 1280, 720);

        const capped = pool.getOptimalCanvasAndContext(1280, 300);
        const po2 = pool.getOptimalCanvasAndContext(1300, 300);

        expect(capped.canvas).not.toBe(po2.canvas);

        pool.returnCanvasAndContext(capped);
        pool.returnCanvasAndContext(po2);

        expect(pool.getOptimalCanvasAndContext(1300, 300).canvas).toBe(po2.canvas);
        expect(pool.getOptimalCanvasAndContext(1280, 300).canvas).toBe(capped.canvas);
    });

    it('should not prune when a screen is re-registered with the same size', () =>
    {
        pool.setScreenSize(1, 1280, 720);

        const canvasAndContext = pool.getOptimalCanvasAndContext(1280, 720);

        pool.returnCanvasAndContext(canvasAndContext);
        pool.setScreenSize(1, 1280, 720);

        expect(pool.getOptimalCanvasAndContext(1280, 720).canvas).toBe(canvasAndContext.canvas);
    });

    it('should prune only the screen buckets when a renderer is removed', () =>
    {
        pool.setScreenSize(1, 1280, 720);

        const screenCanvas = pool.getOptimalCanvasAndContext(1280, 720);
        const po2Canvas = pool.getOptimalCanvasAndContext(256, 256);

        pool.returnCanvasAndContext(screenCanvas);
        pool.returnCanvasAndContext(po2Canvas);

        pool.removeScreen(1);

        // the power-of-two ladder is never pruned
        expect(pool.getOptimalCanvasAndContext(256, 256).canvas).toBe(po2Canvas.canvas);
        expect(pool.getOptimalCanvasAndContext(1280, 720).canvas).not.toBe(screenCanvas.canvas);
    });

    it('should prune the old buckets when a renderer changes size', () =>
    {
        pool.setScreenSize(1, 1280, 720);

        const oldCanvas = pool.getOptimalCanvasAndContext(1280, 720);

        pool.returnCanvasAndContext(oldCanvas);

        pool.setScreenSize(1, 800, 600);

        const newCanvas = pool.getOptimalCanvasAndContext(800, 600);

        expect(newCanvas.canvas).not.toBe(oldCanvas.canvas);
        expect([newCanvas.canvas.width, newCanvas.canvas.height]).toEqual([800, 600]);
    });

    it('should drop a canvas returned after its bucket was pruned', () =>
    {
        pool.setScreenSize(1, 1280, 720);

        const canvasAndContext = pool.getOptimalCanvasAndContext(1280, 720);

        pool.removeScreen(1);

        expect(() => pool.returnCanvasAndContext(canvasAndContext)).not.toThrow();

        pool.setScreenSize(1, 1280, 720);

        expect(pool.getOptimalCanvasAndContext(1280, 720).canvas).not.toBe(canvasAndContext.canvas);
    });

    it('should keep enableFullScreen as a deprecated accessor', () =>
    {
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => { /* silence the deprecation */ });
        const groupSpy = jest.spyOn(console, 'groupCollapsed').mockImplementation(() => { /* silence the group */ });

        expect(pool.enableFullScreen).toBe(false);

        // the deprecation helper logs through console.groupCollapsed when it is available
        const calls: unknown[][] = [...warnSpy.mock.calls, ...groupSpy.mock.calls];

        expect(calls.some((args) => args.some((arg) =>
            typeof arg === 'string' && arg.includes('CanvasPool.enableFullScreen is no longer used')))).toBe(true);

        pool.enableFullScreen = true;

        expect(pool.enableFullScreen).toBe(true);

        warnSpy.mockRestore();
        groupSpy.mockRestore();
    });

    it('should default to willReadFrequently: true and pass canvasOptions to getContext', () =>
    {
        const getContextSpy = jest.spyOn(HTMLCanvasElement.prototype, 'getContext');

        pool.getOptimalCanvasAndContext(64, 64);

        expect(pool.canvasOptions.willReadFrequently).toBe(true);
        expect(getContextSpy).toHaveBeenCalledWith('2d', { willReadFrequently: true });

        getContextSpy.mockRestore();
    });

    it('should respect custom canvasOptions passed to the constructor', () =>
    {
        const getContextSpy = jest.spyOn(HTMLCanvasElement.prototype, 'getContext');
        const customPool = new CanvasPoolClass({ willReadFrequently: false });

        customPool.getOptimalCanvasAndContext(64, 64);

        expect(customPool.canvasOptions.willReadFrequently).toBe(false);
        expect(getContextSpy).toHaveBeenCalledWith('2d', { willReadFrequently: false });

        getContextSpy.mockRestore();
        customPool.clear();
    });

    it('should not return a canvas with a lost 2D context to the pool', () =>
    {
        const canvasAndContext = pool.getOptimalCanvasAndContext(64, 64);

        jest.spyOn(canvasAndContext.context, 'isContextLost').mockReturnValue(true);

        pool.returnCanvasAndContext(canvasAndContext);

        const next = pool.getOptimalCanvasAndContext(64, 64);

        expect(next.canvas).not.toBe(canvasAndContext.canvas);
    });

    it('should discard idle pooled canvases whose 2D context became lost', () =>
    {
        const first = pool.getOptimalCanvasAndContext(64, 64);
        const second = pool.getOptimalCanvasAndContext(64, 64);

        pool.returnCanvasAndContext(first);
        pool.returnCanvasAndContext(second);

        jest.spyOn(second.context, 'isContextLost').mockReturnValue(true);

        const next = pool.getOptimalCanvasAndContext(64, 64);

        expect(next.canvas).toBe(first.canvas);
    });
});
