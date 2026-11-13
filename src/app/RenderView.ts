import EventEmitter from 'eventemitter3';
import { DOMAdapter } from '../environment/adapter';
import { Container } from '../scene/container/Container';
import { warn } from '../utils/logging/warn';
import { ResizeController } from './ResizeController';

import type { ColorSource } from '../color/Color';
import type { ICanvas } from '../environment/canvas/ICanvas';
import type { EventSystemFeatures } from '../events/EventSystem';
import type { Rectangle } from '../maths/shapes/Rectangle';
import type { RenderOptions } from '../rendering/renderers/shared/system/AbstractRenderer';
import type { CanvasView } from '../rendering/renderers/shared/view/CanvasView';
import type { Renderer } from '../rendering/renderers/types';
import type { DestroyOptions } from '../scene/container/destroyTypes';

/**
 * Options for creating a {@link RenderView} via {@link Application#addView}.
 * @category app
 * @standard
 */
export interface RenderViewOptions<R extends Renderer = Renderer>
{
    /**
     * The canvas this view renders to. If omitted, a new canvas is created but not attached to the DOM;
     * append `view.canvas` yourself for events, DOM elements and accessibility to work.
     */
    canvas?: R['canvas'];
    /** The root container rendered to this view's canvas. Defaults to a new {@link Container}. */
    stage?: Container;
    /** The color used to clear the canvas before each render. Defaults to the renderer's background. */
    clearColor?: ColorSource;
    /**
     * Whether {@link Application#render} renders this view. Set `false` to pause a view without removing it.
     * @default true
     */
    enabled?: boolean;
    /**
     * The window or element this view's canvas follows in size, like {@link Application#resizeTo}
     * does for the main canvas
     */
    resizeTo?: Window | HTMLElement;
    /** If provided with `height`, resizes the view's canvas once on creation. */
    width?: number;
    /** If provided with `width`, resizes the view's canvas once on creation. */
    height?: number;
    /** The resolution / device pixel ratio for this view's canvas. Defaults to the renderer's resolution. */
    resolution?: number;
    /** Whether the canvas's CSS size is kept independent of its resolution. Defaults to the renderer's setting. */
    autoDensity?: boolean;
    /**
     * Whether this view's canvas receives pointer, wheel and other interaction events.
     * @default true
     */
    events?: boolean;
    /**
     * Whether this view's canvas gets its own accessibility overlay.
     * @default true
     */
    accessibility?: boolean;
    /**
     * Whether `DOMContainer` elements in this view's stage are positioned over its canvas.
     * @default true
     */
    dom?: boolean;
    /** Event system features for this canvas, merged over the renderer's `eventFeatures`. */
    eventFeatures?: Partial<EventSystemFeatures>;
    /**
     * Whether this view's canvas is antialiased (MSAA). Defaults to the renderer's `antialias`.
     * Only WebGPU applies it; WebGL multiView draws every canvas through one shared context.
     */
    antialias?: boolean;
    /**
     * Whether this view's canvas is transparent. Defaults to `true` when the renderer's background alpha
     * is below 1. Only WebGPU applies it; WebGL multiView draws every canvas through one shared context.
     */
    transparent?: boolean;
    /**
     * Whether the view's canvas is cleared before each render. The app's `clearBeforeRender` applies only
     * to the primary view, so an added view clears to its `clearColor` unless you set this.
     *
     * Setting `false` skips the clear, but don't rely on it to keep the previous frame: WebGL multiView
     * copies each frame from a shared context canvas, and on WebGPU it depends on antialias and the GPU.
     * @default true
     */
    clear?: boolean;
}

/**
 * A canvas the {@link Application} renders a stage to
 *
 * Every application has a {@link Application#primaryView primaryView} wrapping the renderer's own canvas
 * and {@link Application#stage}. {@link Application#addView} creates more views so one renderer can draw
 * to several canvases (multiView). Each view pairs a canvas with its own stage, clear color and resize
 * target.
 *
 * Destroying a view removes it from {@link Application#views}, the same as {@link Application#removeView}.
 * @example
 * ```ts
 * const app = new Application();
 * await app.init({ multiView: true });
 *
 * const minimap = app.addView({ canvas: minimapCanvas, clearColor: 0x222222 });
 * minimap.stage.addChild(mapSprite);
 *
 * // app.render() renders the primary view and every added view each frame
 * ```
 * @category app
 * @standard
 */
export class RenderView<R extends Renderer = Renderer> extends EventEmitter<{
    destroy: RenderView<R>,
}>
{
    /** The canvas this view renders to. */
    public canvas: R['canvas'];
    /** The root container rendered to this view's canvas. */
    public stage: Container;
    /** The color used to clear the canvas before each render, or undefined to use the renderer's background. */
    public clearColor?: ColorSource;
    /** Whether {@link Application#render} renders this view. */
    public enabled: boolean;
    /** Whether this is the application's primary view, which wraps the renderer's own canvas and stage. */
    public readonly isPrimary: boolean;

    private _renderer: R;
    /** The renderer's record of a secondary canvas. Null for the primary view, which uses the renderer's main view. */
    private _canvasView: CanvasView | null = null;
    /** Whether this view created its canvas, and so removes it from the DOM on destroy. */
    private readonly _ownsCanvas: boolean;
    /** Clear flag passed to `renderer.render`; `undefined` takes the renderer's default for the canvas */
    private readonly _clear: boolean | undefined;
    private readonly _resizeController: ResizeController;
    /**
     * Reused every frame to avoid an allocation per view. `renderer.render` writes defaults into it,
     * so {@link RenderView#render} resets every field first.
     */
    private readonly _renderOptions: RenderOptions;

    /**
     * @param renderer - the renderer all views share
     * @param options - the view configuration
     * @param isPrimary - whether this is the application's primary view
     */
    constructor(renderer: R, options: RenderViewOptions<R> = {}, isPrimary = false)
    {
        super();

        this._renderer = renderer;
        this.isPrimary = isPrimary;

        this._ownsCanvas = !options.canvas && !isPrimary;
        this.canvas = options.canvas
            ?? (isPrimary ? renderer.canvas : DOMAdapter.get().createCanvas() as R['canvas']);

        this.stage = options.stage ?? new Container();
        this.clearColor = options.clearColor;
        this.enabled = options.enabled ?? true;

        this._clear = options.clear;

        // #if _DEBUG
        if (options.clear === false && !isPrimary)
        {
            const context = (renderer as Renderer & { context?: { multiView?: boolean } }).context;

            if (context && 'multiView' in context && context.multiView)
            {
                warn('RenderView: clear:false does not accumulate draws for a secondary view. Under WebGL '
                    + 'multiView every canvas presents by blitting from a shared context canvas, so this '
                    + 'view\'s previous-frame pixels are not preserved.');
            }
        }
        // #endif

        // resizing clears the canvas, so redraw straight away rather than show a blank frame
        this._resizeController = new ResizeController(this.canvas, (width, height) =>
        {
            this.resize(width, height);
            if (this.enabled) this.render();
        });

        this._renderOptions = { container: this.stage };

        // registering the canvas gives it its own events, accessibility and DOM state
        if (!isPrimary)
        {
            this._canvasView = renderer.addView({
                canvas: this.canvas,
                resolution: options.resolution,
                autoDensity: options.autoDensity,
                events: options.events,
                accessibility: options.accessibility,
                dom: options.dom,
                eventFeatures: options.eventFeatures,
                antialias: options.antialias,
                transparent: options.transparent,
            });
        }

        if (options.width !== undefined && options.height !== undefined)
        {
            this.resize(options.width, options.height, options.resolution);
        }

        if (options.resizeTo)
        {
            this.resizeTo = options.resizeTo;
        }
    }

    /**
     * The renderer's {@link CanvasView} for this view's canvas, or null for the primary view, whose
     * canvas is the renderer's main view at `renderer.views[0]`.
     */
    public get canvasView(): CanvasView | null
    {
        return this._canvasView;
    }

    /**
     * The window or element this view's canvas follows in size. Setting it resizes the canvas immediately,
     * then on every window resize, or whenever the element's size changes. Set `null` to stop.
     *
     * An element works as it does for {@link Application#resizeTo}. The canvas takes the element's content box
     * and gets `display: block`, and the element's size must come from the layout, not from the canvas.
     *
     * The view renders again after each resize, if it's enabled. For the primary view, use
     * {@link Application#resizeTo}.
     */
    public get resizeTo(): Window | HTMLElement
    {
        return this._resizeController.resizeTo;
    }

    public set resizeTo(dom: Window | HTMLElement | null)
    {
        this._resizeController.resizeTo = dom ?? null;
    }

    /**
     * The CSS-pixel viewport of this view, `(0, 0, width, height)`. The primary view reports the
     * renderer's screen; a secondary view reports its own canvas size.
     */
    public get screen(): Rectangle
    {
        return this.isPrimary ? this._renderer.screen : this._canvasView.screen;
    }

    /** Renders this view's stage to its canvas. Called for every enabled view by {@link Application#render}. */
    public render(): void
    {
        // renderer.render normalizes clearColor and defaults target and transform in place, so
        // reset every field; the primary view leaves `target` unset to take the main-view path
        const options = this._renderOptions;

        options.container = this.stage;
        options.target = this.isPrimary ? undefined : this.canvas;
        options.clearColor = this.clearColor;
        options.clear = this._clear;
        options.transform = undefined;

        this._renderer.render(options);
    }

    /**
     * Resizes this view's canvas. The primary view resizes the renderer itself; a secondary view
     * resizes only its own canvas source, leaving the renderer's main view untouched.
     * @param width - the width in CSS pixels
     * @param height - the height in CSS pixels
     * @param resolution - the resolution / device pixel ratio; defaults to the view's current resolution
     */
    public resize(width: number, height: number, resolution?: number): void
    {
        if (this.isPrimary)
        {
            this._renderer.resize(width, height, resolution);

            return;
        }

        // CanvasSource.resize keeps the current resolution when none is passed
        this._canvasView!.source.resize(width, height, resolution);
    }

    /**
     * Destroys this view and removes it from {@link Application#views}
     *
     * The renderer stops holding the canvas, so you can drop it or pass it to {@link Application#addView}
     * again. A canvas you passed in stays in the DOM; a canvas the view created is removed. The stage is
     * kept unless `stageDestroyOptions` is passed.
     * @param stageDestroyOptions - if provided, the view's stage is destroyed with these options
     */
    public destroy(stageDestroyOptions?: DestroyOptions): void
    {
        this.emit('destroy', this);
        this.removeAllListeners();

        this._resizeController.destroy();

        if (this._canvasView)
        {
            this._renderer.removeView(this._canvasView);
            this._canvasView = null;
        }

        if (stageDestroyOptions !== undefined)
        {
            this.stage?.destroy(stageDestroyOptions);
        }

        if (this._ownsCanvas)
        {
            const canvas = this.canvas as ICanvas as HTMLCanvasElement;

            canvas?.parentNode?.removeChild(canvas);
        }

        this.stage = null;
        this.canvas = null;
        this._renderer = null;
    }
}
