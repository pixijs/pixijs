/**
 * Watches a window or element for size changes and reports its CSS-pixel size, at most once per animation frame
 *
 * A window is watched with a `resize` listener and an element with a `ResizeObserver`. Shared by
 * {@link ResizePlugin}, which resizes the renderer, and {@link RenderView}, which resizes one view's canvas.
 * @category app
 * @internal
 */
export class ResizeController
{
    private readonly _doResize: (width: number, height: number) => void;
    private readonly _boundQueueResize: () => void;
    private _resizeId: number | null = null;
    private _resizeTo: Window | HTMLElement | null = null;
    private _resizeObserver: ResizeObserver | null = null;

    /** @param doResize - called with the target's CSS-pixel width and height on each resize */
    constructor(doResize: (width: number, height: number) => void)
    {
        this._doResize = doResize;
        this._boundQueueResize = (): void => this.queueResize();
    }

    /**
     * The window or element to follow. Setting it resizes immediately; `null` stops watching.
     *
     * An element is watched with a `ResizeObserver`, so layout changes that don't resize the window are caught.
     */
    public get resizeTo(): Window | HTMLElement | null
    {
        return this._resizeTo;
    }

    public set resizeTo(target: Window | HTMLElement | null)
    {
        this._detachListener();
        this._resizeTo = target;

        if (target)
        {
            this._attachListener(target);
            this.resizeNow();
        }
    }

    /** Queues a resize for the next animation frame, replacing any already queued. Does nothing without a target. */
    public queueResize(): void
    {
        if (!this._resizeTo)
        {
            return;
        }

        this.cancelResize();
        this._resizeId = globalThis.requestAnimationFrame((): void => this.resizeNow());
    }

    /** Cancels a resize queued by {@link ResizeController#queueResize}, if any. */
    public cancelResize(): void
    {
        if (this._resizeId !== null)
        {
            globalThis.cancelAnimationFrame(this._resizeId);
            this._resizeId = null;
        }
    }

    /** Cancels any queued resize and resizes to the target's current size. Does nothing without a target. */
    public resizeNow(): void
    {
        this.cancelResize();

        if (!this._resizeTo)
        {
            return;
        }

        const { width, height } = this._measureTarget(this._resizeTo);

        this._doResize(width, height);
    }

    /**
     * Measures the window's `innerWidth`/`innerHeight`, or an element's `clientWidth`/`clientHeight`
     * @param target - the window or element being resized to
     * @returns the target's width and height in CSS pixels
     */
    private _measureTarget(target: Window | HTMLElement): { width: number; height: number }
    {
        if (target === globalThis.window)
        {
            return { width: globalThis.innerWidth, height: globalThis.innerHeight };
        }

        const { clientWidth, clientHeight } = target as HTMLElement;

        return { width: clientWidth, height: clientHeight };
    }

    /** Stops watching the target and cancels any queued resize. */
    public destroy(): void
    {
        this._detachListener();
        this.cancelResize();
        this._resizeTo = null;
    }

    /**
     * Watches an element with a `ResizeObserver`; the window, or any target where `ResizeObserver`
     * is unavailable, uses a window `resize` listener
     * @param target - the window or element to watch for size changes
     */
    private _attachListener(target: Window | HTMLElement): void
    {
        if (target !== globalThis.window && 'ResizeObserver' in globalThis)
        {
            this._resizeObserver = new ResizeObserver(this._boundQueueResize);
            this._resizeObserver.observe(target as HTMLElement);
        }
        else
        {
            globalThis.addEventListener('resize', this._boundQueueResize);
        }
    }

    private _detachListener(): void
    {
        globalThis.removeEventListener('resize', this._boundQueueResize);

        if (this._resizeObserver)
        {
            this._resizeObserver.disconnect();
            this._resizeObserver = null;
        }
    }
}
