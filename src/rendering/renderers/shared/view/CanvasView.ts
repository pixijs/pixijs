import { Rectangle } from '../../../../maths/shapes/Rectangle';

import type { ICanvas } from '../../../../environment/canvas/ICanvas';
import type { EventSystemFeatures } from '../../../../events/EventSystem';
import type { Container } from '../../../../scene/container/Container';
import type { RenderTarget } from '../renderTarget/RenderTarget';
import type { CanvasSource } from '../texture/sources/CanvasSource';

/**
 * Options for registering an additional canvas with {@link AbstractRenderer#addView}
 *
 * Every field is optional. Unset fields take the renderer's setting, except the participation flags
 * (`events`, `accessibility`, `dom`), which default to `true`.
 * @category rendering
 * @advanced
 */
export interface CanvasViewOptions
{
    /** The canvas to draw to. When omitted, a new canvas is created; append `view.canvas` to the page yourself. */
    canvas?: ICanvas;
    /** The resolution / device pixel ratio of the canvas. Defaults to the renderer's resolution. */
    resolution?: number;
    /**
     * Whether the canvas is sized in CSS pixels so it can be presented at resolutions other than 1
     *
     * Defaults to the renderer's autoDensity.
     */
    autoDensity?: boolean;
    /**
     * Whether the canvas receives pointer, wheel and other interaction events
     * @default true
     */
    events?: boolean;
    /**
     * Whether the canvas gets its own accessibility overlay
     * @default true
     */
    accessibility?: boolean;
    /**
     * Whether `DOMContainer` elements rendered to the canvas are positioned over it
     * @default true
     */
    dom?: boolean;
    /** Event system features for this canvas, overriding the renderer's `eventFeatures` */
    eventFeatures?: Partial<EventSystemFeatures>;
    /**
     * Whether the canvas is antialiased
     *
     * Defaults to the renderer's antialias. WebGPU only: WebGL multiView draws every canvas through
     * one shared context, so every canvas uses the renderer's setting.
     */
    antialias?: boolean;
    /**
     * Whether the canvas is transparent (the WebGPU canvas `alphaMode`)
     *
     * Defaults to `true` when the renderer's background alpha is below 1. WebGPU only: WebGL multiView
     * draws every canvas through one shared context, so every canvas uses the renderer's setting.
     */
    transparent?: boolean;
}

/**
 * A canvas the renderer draws to, with the settings it was registered with
 *
 * The renderer registers its own canvas as the main view at `renderer.views[0]`.
 * {@link AbstractRenderer#addView} registers more, so one renderer can draw to several canvases
 * (multiView). Systems with per-canvas state (events, accessibility, DOM) create and drop that state
 * from the renderer's `viewAdded` and `viewRemoved` runners.
 * @category rendering
 * @advanced
 */
export class CanvasView
{
    /** The canvas this view draws to */
    public readonly canvas: ICanvas;
    /**
     * The canvas source backing the canvas
     *
     * Resize a secondary view with `view.source.resize(width, height)`, and the main view with
     * {@link AbstractRenderer#resize}.
     */
    public readonly source: CanvasSource;
    /** The render target the renderer draws into when rendering to this view */
    public readonly renderTarget: RenderTarget;
    /** Whether this is the renderer's own main canvas */
    public readonly isMain: boolean;
    /** Whether this view participates in the event system */
    public readonly events: boolean;
    /** Whether this view participates in the accessibility system */
    public readonly accessibility: boolean;
    /** Whether this view participates in DOM element rendering */
    public readonly dom: boolean;
    /** Event system features for this canvas, overriding the renderer's `eventFeatures` */
    public readonly eventFeatures?: Partial<EventSystemFeatures>;
    /**
     * The CSS-pixel area of the canvas, `(0, 0, source.width, source.height)`
     *
     * Kept current as the canvas resizes, so it can be used as a `filterArea` or `hitArea` covering the
     * whole canvas.
     */
    public readonly screen: Rectangle;
    /**
     * The container last rendered to this canvas, recorded by {@link ViewSystem#prerender}
     *
     * The events, accessibility and DOM systems read it as an added view's scene; for the main view they
     * read {@link AbstractRenderer#lastObjectRendered}.
     * @internal
     */
    public lastObjectRendered: Container | null = null;

    /**
     * @param options - The fully resolved view. {@link AbstractRenderer#addView} applies the defaults
     *        before constructing it.
     * @param options.canvas
     * @param options.source
     * @param options.renderTarget
     * @param options.isMain
     * @param options.events
     * @param options.accessibility
     * @param options.dom
     * @param options.eventFeatures
     */
    constructor(options: {
        canvas: ICanvas;
        source: CanvasSource;
        renderTarget: RenderTarget;
        isMain: boolean;
        events: boolean;
        accessibility: boolean;
        dom: boolean;
        eventFeatures?: Partial<EventSystemFeatures>;
    })
    {
        this.canvas = options.canvas;
        this.source = options.source;
        this.renderTarget = options.renderTarget;
        this.isMain = options.isMain;
        this.events = options.events;
        this.accessibility = options.accessibility;
        this.dom = options.dom;
        this.eventFeatures = options.eventFeatures;

        this.screen = new Rectangle(0, 0, options.source.width, options.source.height);
        this.source.on('resize', this._onSourceResize, this);
    }

    /**
     * Stops following the canvas source's size, when the renderer removes the view
     * @internal
     */
    public destroy(): void
    {
        this.source.off('resize', this._onSourceResize, this);
    }

    /** Whether the canvas is antialiased, read from its canvas source */
    public get antialias(): boolean
    {
        return this.source.antialias;
    }

    /** Whether the canvas is transparent, read from its canvas source */
    public get transparent(): boolean
    {
        return this.source.transparent;
    }

    /** The resolution / device pixel ratio of the canvas, read from its canvas source */
    public get resolution(): number
    {
        return this.source.resolution;
    }

    /** Whether the canvas is sized in CSS pixels for resolutions other than 1, read from its canvas source */
    public get autoDensity(): boolean
    {
        return this.source.autoDensity;
    }

    private _onSourceResize(): void
    {
        this.screen.width = this.source.width;
        this.screen.height = this.source.height;
    }
}
