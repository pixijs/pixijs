import type { ICanvas } from '../../../../environment/canvas/ICanvas';
import type { Container } from '../../../../scene/container/Container';
import type { Renderer } from '../../types';
import type { CanvasView } from './CanvasView';

/**
 * The minimum shape of the per-canvas data a {@link ViewTracker} stores
 *
 * The tracker only touches `rootContainer`; each system extends this with its own per-canvas state.
 * @internal
 */
export interface TrackedViewData
{
    /** The container last rendered to this view's canvas, recorded by {@link ViewTracker#setActive} */
    rootContainer: Container | null;
}

/**
 * Configuration for a {@link ViewTracker}
 *
 * Each per-canvas system (events, accessibility, DOM) supplies which views it participates in and how
 * to create and destroy its data; the tracker does the bookkeeping.
 * @internal
 */
export interface ViewTrackerOptions<TData extends TrackedViewData>
{
    /** The renderer whose views this tracker mirrors */
    renderer: Renderer;
    /** Whether a view participates in this system, e.g. `v => v.events` */
    participates: (view: CanvasView) => boolean;
    /** Builds the per-canvas data for a newly added view */
    create: (view: CanvasView) => TData;
    /** Tears down per-canvas data that is being removed */
    destroy: (data: TData) => void;
    /** Called after any add or remove, so callers can rebuild derived state (snapshots, feature unions) */
    onChange?: () => void;
}

/**
 * Tracks one system's per-canvas state across the renderer's views
 *
 * {@link EventSystem}, {@link AccessibilitySystem} and {@link DOMPipe} each keep one to map a canvas
 * to their state for it. {@link ViewSystem} resolves which view a frame targets; the tracker records
 * the container rendered to it and resolves each view's root container.
 * @internal
 */
export class ViewTracker<TData extends TrackedViewData>
{
    /** The data for the main canvas, or for a custom element registered as main via {@link ViewTracker#register} */
    public mainView: TData | null = null;

    /** The data the current frame renders to, set by {@link ViewTracker#setActive} */
    private _activeView: TData | null = null;

    /** Per-canvas data keyed by its canvas or element */
    private readonly _views: Map<ICanvas | EventTarget, TData> = new Map();
    private readonly _renderer: Renderer;
    private readonly _participates: (view: CanvasView) => boolean;
    private readonly _create: (view: CanvasView) => TData;
    private readonly _destroy: (data: TData) => void;
    private readonly _onChange?: () => void;

    /**
     * @param options - the participation check and create/destroy callbacks for this system
     */
    constructor(options: ViewTrackerOptions<TData>)
    {
        this._renderer = options.renderer;
        this._participates = options.participates;
        this._create = options.create;
        this._destroy = options.destroy;
        this._onChange = options.onChange;
    }

    /** The number of tracked views */
    public get size(): number
    {
        return this._views.size;
    }

    /**
     * A snapshot of the tracked data, safe to iterate while views are added or removed
     *
     * Allocates a new array on every call. Cache it rather than calling it per frame or per event,
     * as {@link EventSystem} does for its pointer fan-out.
     * @returns a new array of the tracked data
     */
    public values(): TData[]
    {
        return [...this._views.values()];
    }

    /**
     * Looks up the data for a canvas or element
     * @param key - the canvas (from a view) or the native event target the data was keyed by
     * @returns the tracked data, or `undefined` when nothing is registered for the key
     */
    public get(key: ICanvas | EventTarget): TData | undefined
    {
        return this._views.get(key);
    }

    /**
     * Adds a view from the `viewAdded` runner, keyed by `view.canvas`
     *
     * Skips views that don't participate. A secondary view already tracked for the canvas is reused
     * (the runner can fire more than once). A main view replaces the current main, destroying it first.
     * @param view - the canvas view that was added
     * @returns the data for the view, or `null` when the view does not participate
     */
    public addFromView(view: CanvasView): TData | null
    {
        if (!this._participates(view)) return null;

        const existing = this._views.get(view.canvas);

        if (existing && !view.isMain) return existing;

        if (view.isMain && this.mainView) this._removeData(this.mainView);

        const data = this._create(view);

        this.register(view.canvas, view.isMain, data);

        return data;
    }

    /**
     * Stores pre-built data under a key, for a custom element with no {@link CanvasView}
     *
     * Used by {@link EventSystem#setTargetElement}. Sets {@link ViewTracker#mainView} when `isMain` and
     * fires `onChange`, but doesn't call `create`. Unlike {@link ViewTracker#addFromView}, it doesn't
     * destroy an existing main view, so a caller replacing the main view must remove the old one first
     * with {@link ViewTracker#removeByKey}.
     * @param key - the canvas or element to key the data by
     * @param isMain - whether this data is the main view
     * @param data - the pre-built data object to store
     */
    public register(key: ICanvas | EventTarget, isMain: boolean, data: TData): void
    {
        this._views.set(key, data);

        if (isMain)
        {
            this.mainView = data;
        }

        this._onChange?.();
    }

    /**
     * Removes a view from the `viewRemoved` runner, destroying the data keyed by `view.canvas`
     * @param view - the canvas view that was removed
     */
    public removeView(view: CanvasView): void
    {
        this.removeByKey(view.canvas);
    }

    /**
     * Destroys and unregisters the data for a key, then fires `onChange`
     *
     * Clears the active view and {@link ViewTracker#mainView} if they pointed at it. Does nothing when
     * the key isn't registered.
     * @param key - the canvas or element whose data should be removed
     */
    public removeByKey(key: ICanvas | EventTarget): void
    {
        const data = this._views.get(key);

        if (!data) return;

        this._destroy(data);
        this._views.delete(key);

        if (this._activeView === data)
        {
            this._activeView = null;
        }

        if (this.mainView === data)
        {
            this.mainView = null;
        }

        this._onChange?.();
    }

    /**
     * Records the frame's active view and the container being rendered to it
     *
     * Call it from a `prerender` hook, before the back buffer swaps `options.target` in `renderStart`.
     * {@link ViewSystem#prerender} has already resolved the view: ViewSystem (priority 0) joins the runner
     * before EventSystem (-1), and DOMPipe and AccessibilitySystem add themselves after init.
     * @param view - the on-screen view this frame targets, from {@link ViewSystem#activeView}
     * @param container - the container being rendered to the view
     * @returns the resolved data, or `null` for an unregistered (offscreen / texture) target
     */
    public setActive(view: CanvasView | null, container: Container): TData | null
    {
        const data = view ? this._views.get(view.canvas) : undefined;

        this._activeView = data ?? null;

        if (data)
        {
            data.rootContainer = container;
        }

        return this._activeView;
    }

    /**
     * Returns the active view and clears it, for a `postrender` hook that consumes it once per frame
     * @returns the data resolved by the last {@link ViewTracker#setActive}, or `null`
     */
    public consumeActive(): TData | null
    {
        const data = this._activeView;

        this._activeView = null;

        return data;
    }

    /** Clears the active view without consuming it, e.g. when a system deactivates */
    public clearActive(): void
    {
        this._activeView = null;
    }

    /**
     * The hit-test / scene root for a view
     *
     * The main view uses {@link AbstractRenderer#lastObjectRendered}; other views use the container
     * last rendered to their canvas.
     * @param data - the tracked data to resolve the root for
     * @returns the root container, or `null` when nothing has been rendered to the view yet
     */
    public rootFor(data: TData): Container | null
    {
        return data === this.mainView
            ? (this._renderer.lastObjectRendered ?? data.rootContainer)
            : data.rootContainer;
    }

    /**
     * Whether a view's root container, from {@link ViewTracker#rootFor}, contains a container
     * @param data - the tracked data whose root to search
     * @param container - the container to look for
     * @returns `true` when the container is the root or one of its descendants
     */
    public contains(data: TData, container: Container): boolean
    {
        const root = this.rootFor(data);

        if (!root) return false;

        for (let node = container; node; node = node.parent)
        {
            if (node === root) return true;
        }

        return false;
    }

    /** Destroys all tracked data and clears the main and active views */
    public destroyAll(): void
    {
        for (const data of this._views.values())
        {
            this._destroy(data);
        }

        this._views.clear();
        this.mainView = null;
        this._activeView = null;
    }

    /**
     * Removes data found by identity, for replacing the main view when its key isn't at hand
     * @param data - the data to remove
     */
    private _removeData(data: TData): void
    {
        for (const [key, value] of this._views)
        {
            if (value === data)
            {
                this.removeByKey(key);

                return;
            }
        }
    }
}
