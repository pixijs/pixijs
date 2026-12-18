import { DOMAdapter } from '../../../../environment/adapter';
import { ExtensionType } from '../../../../extensions/Extensions';
import { Rectangle } from '../../../../maths/shapes/Rectangle';
import { deprecation, v8_0_0 } from '../../../../utils/logging/deprecation';
import { warn } from '../../../../utils/logging/warn';
import { type Renderer, type RendererOptions, RendererType } from '../../types';
import { RenderTarget } from '../renderTarget/RenderTarget';
import { CanvasPool } from '../texture/CanvasPool';
import { CanvasSource } from '../texture/sources/CanvasSource';
import { TexturePool } from '../texture/TexturePool';
import { getCanvasTexture, hasCachedCanvasTexture } from '../texture/utils/getCanvasTexture';
import { CanvasView } from './CanvasView';

import type { ICanvas } from '../../../../environment/canvas/ICanvas';
import type { Size } from '../../../../maths/misc/Size';
import type { TypeOrBool } from '../../../../scene/container/destroyTypes';
import type { WebGLRenderer } from '../../gl/WebGLRenderer';
import type { RenderSurface } from '../renderTarget/RenderTargetSystem';
import type { RenderOptions } from '../system/AbstractRenderer';
import type { System } from '../system/System';
import type { TEXTURE_FORMATS } from '../texture/const';
import type { Texture } from '../texture/Texture';
import type { CanvasViewOptions } from './CanvasView';

/**
 * Options passed to the ViewSystem
 * @category rendering
 * @advanced
 */
export interface ViewSystemOptions
{
    /**
     * The width of the screen.
     * @default 800
     */
    width?: number;
    /**
     * The height of the screen.
     * @default 600
     */
    height?: number;
    /** The canvas to use as a view, optional. */
    canvas?: ICanvas;
    /**
     * Alias for `canvas`.
     * @deprecated since 8.0.0
     */
    view?: ICanvas;
    /**
     * Resizes canvas view in CSS pixels to allow for resolutions other than 1.
     *
     * This is only supported for HTMLCanvasElement
     * and will be ignored if the canvas is an OffscreenCanvas.
     */
    autoDensity?: boolean;
    /** The resolution / device pixel ratio of the renderer. */
    resolution?: number;
    /** Whether to enable anti-aliasing. This may affect performance. */
    antialias?: boolean;
    /** Whether to ensure the main view has can make use of the depth buffer. Always true for WebGL renderer. */
    depth?: boolean;
    /**
     * WebGPU only, with `antialias`. WebGL ignores it. Discards the canvas's multisample buffers at the end of each pass
     * instead of writing them to memory: depth/stencil, and colour on GPUs that aren't tile-based (tile-based GPUs
     * already discard colour). Only for apps that never reopen the canvas pass while still needing its depth or stencil:
     * no filters or masks popping back onto it, no second `render` with `clear: false`.
     * See {@link TextureSourceOptions.transient}.
     * @default false
     */
    transient?: boolean;
    /**
     * WebGPU only. The format the canvas is set up with: `bgra8unorm`, `rgba8unorm` or `rgba16float`.
     * WebGL and the canvas renderer ignore it.
     * Defaults to the browser's preferred canvas format (`bgra8unorm` on most desktops, `rgba8unorm` on Android),
     * as the other 8-bit format can cost the browser an extra full-screen copy every frame.
     * Pass `rgba16float` for an HDR canvas; it never costs that copy.
     * @default navigator.gpu.getPreferredCanvasFormat()
     */
    format?: TEXTURE_FORMATS;
}

/**
 * Options for destroying the ViewSystem.
 * @category rendering
 * @advanced
 */
export interface ViewSystemDestroyOptions
{
    /** Whether to remove the view element from the DOM. Defaults to `false`. */
    removeView?: boolean;
}

/**
 * Manages the renderer's main canvas and any extra canvases registered with {@link ViewSystem#addView}
 * @category rendering
 * @advanced
 */
export class ViewSystem implements System<ViewSystemOptions, TypeOrBool<ViewSystemDestroyOptions> >
{
    /** @ignore */
    public static extension = {
        type: [
            ExtensionType.WebGLSystem,
            ExtensionType.WebGPUSystem,
            ExtensionType.CanvasSystem,
        ],
        name: 'view',
        priority: 0,
    } as const;

    /** The default options for the view system. */
    public static defaultOptions: ViewSystemOptions = {
        /**
         * {@link WebGLOptions.width}
         * @default 800
         */
        width: 800,
        /**
         * {@link WebGLOptions.height}
         * @default 600
         */
        height: 600,
        /**
         * {@link WebGLOptions.autoDensity}
         * @default false
         */
        autoDensity: false,
        /**
         * {@link WebGLOptions.antialias}
         * @default false
         */
        antialias: false,
    };

    /** The canvas element that everything is drawn to. */
    public canvas!: ICanvas;

    /** The texture that is used to draw the canvas to the screen. */
    public texture: Texture<CanvasSource>;

    private readonly _views: CanvasView[] = [];
    /** Each view keyed by its canvas source, for {@link ViewSystem#viewForTarget} */
    private readonly _viewBySource = new Map<CanvasSource, CanvasView>();
    /** Each view's source 'destroy' handler, kept so removeView and destroy can detach it */
    private readonly _viewDestroyHandlers: Map<CanvasView, () => void> = new Map();
    /**
     * Sources addView created for a canvas with no cached texture, destroyed on removeView so the
     * module-level canvas texture cache stops pinning the canvas
     */
    private readonly _createdSources = new Set<CanvasSource>();
    /**
     * The CSS size of each canvas whose source removeView destroyed. A new source reads the canvas's pixel
     * size as its CSS size, so without this, adding the canvas again at resolution 2 would double it.
     */
    private readonly _releasedSizes = new WeakMap<ICanvas, Size>();
    private _activeView: CanvasView | null = null;

    /** The canvases the renderer draws to, with the main view at index 0 */
    public get views(): readonly CanvasView[]
    {
        return this._views;
    }

    /**
     * The view the current render draws to, or null when the target isn't a registered canvas
     *
     * Set in prerender, before the WebGL back buffer swaps `options.target`, and kept until the next
     * render, so postrender hooks read it too.
     */
    public get activeView(): CanvasView | null
    {
        return this._activeView;
    }

    /**
     * Whether CSS dimensions of canvas view should be resized to screen dimensions automatically.
     * This is only supported for HTMLCanvasElement and will be ignored if the canvas is an OffscreenCanvas.
     * @type {boolean}
     */
    public get autoDensity(): boolean
    {
        return this.texture.source.autoDensity;
    }
    public set autoDensity(value: boolean)
    {
        this.texture.source.autoDensity = value;
    }

    /** Whether to enable anti-aliasing. This may affect performance. */
    public antialias: boolean;

    /**
     * Measurements of the screen. (0, 0, screenWidth, screenHeight).
     *
     * Its safe to use as filterArea or hitArea for the whole stage.
     */
    public screen: Rectangle;
    /** The render target that the view is drawn to. */
    public renderTarget: RenderTarget;

    private readonly _renderer: Renderer;

    /** The resolution / device pixel ratio of the renderer. */
    get resolution(): number
    {
        return this.texture.source._resolution;
    }

    set resolution(value: number)
    {
        this.texture.source.resize(
            this.texture.source.width,
            this.texture.source.height,
            value
        );
    }

    constructor(renderer: Renderer)
    {
        this._renderer = renderer;
    }

    /**
     * initiates the view system
     * @param options - the options for the view
     */
    public init(options: ViewSystemOptions): void
    {
        options = {
            ...ViewSystem.defaultOptions,
            ...options,
        };

        if (options.view)
        {
            // #if _DEBUG
            deprecation(v8_0_0, 'ViewSystem.view has been renamed to ViewSystem.canvas');
            // #endif

            options.canvas = options.view;
        }

        this.screen = new Rectangle(0, 0, options.width, options.height);
        this.canvas = options.canvas || DOMAdapter.get().createCanvas();
        this.antialias = !!options.antialias;

        // `depth` asks for a depth buffer here, but on a TextureSource it's a 3D texture's depth,
        // so it goes to the render target and not to the canvas source
        const { depth, ...canvasOptions } = options;

        // only WebGPU sets up the canvas with a format
        if (!canvasOptions.format && this._renderer.type === RendererType.WEBGPU)
        {
            canvasOptions.format = DOMAdapter.get().getNavigator().gpu.getPreferredCanvasFormat() as TEXTURE_FORMATS;
        }

        this.texture = getCanvasTexture(this.canvas, canvasOptions);
        this.renderTarget = new RenderTarget({
            colorTextures: [this.texture],
            depth: !!depth,
            isRoot: true,
        });

        // so `render({ target: renderer.canvas })` resolves to this render target instead of a duplicate
        this._renderer.renderTarget.registerRenderTarget(this.canvas, this.renderTarget);
        this._renderer.renderTarget.registerRenderTarget(this.texture.source, this.renderTarget);

        this.texture.source.transparent = (options as RendererOptions).backgroundAlpha < 1;

        // the pools follow every change of pixel size, the resolution setter's included
        this.texture.source.on('resize', this._updateScreenSize, this);

        this.resolution = options.resolution;

        this._updateScreenSize();

        const rendererOptions = options as RendererOptions;

        // the per-canvas systems (events, accessibility, DOM) already listen to viewAdded, so this sets
        // up their main-canvas state. Accessibility's enabledByDefault/activateOnTab still decide when it activates.
        const mainView = new CanvasView({
            canvas: this.canvas,
            source: this.texture.source,
            renderTarget: this.renderTarget,
            isMain: true,
            events: true,
            accessibility: true,
            dom: true,
            eventFeatures: rendererOptions.eventFeatures,
        });

        this._views.push(mainView);
        this._viewBySource.set(mainView.source, mainView);
        this._renderer.runners.viewAdded.emit(mainView);
    }

    /**
     * Resizes the screen and canvas to the specified dimensions.
     * @param desiredScreenWidth - The new width of the screen.
     * @param desiredScreenHeight - The new height of the screen.
     * @param resolution
     */
    public resize(desiredScreenWidth: number, desiredScreenHeight: number, resolution: number): void
    {
        this.texture.source.resize(desiredScreenWidth, desiredScreenHeight, resolution);

        // a new resolution that leaves the pixel size as it was raises no resize event
        this._updateScreenSize();

        this.screen.width = this.texture.frame.width;
        this.screen.height = this.texture.frame.height;
    }

    /**
     * Registers an additional canvas with the renderer (multiView)
     *
     * Registering a canvas that already backs a view returns that view. Destroying the canvas's source
     * removes the view. Throws on a WebGL renderer created without `multiView: true`.
     * @param options - The options describing the view to register.
     * @returns The registered view.
     * @advanced
     */
    public addView(options: CanvasViewOptions): CanvasView
    {
        // without multiView every canvas target binds the main canvas's framebuffer, so the added view
        // would draw over the main canvas and leave its own canvas blank
        if (this._renderer.type === RendererType.WEBGL && !(this._renderer as WebGLRenderer).context.multiView)
        {
            throw new Error('ViewSystem.addView: WebGL can only render to added canvases when created with '
                + 'multiView: true. Pass multiView: true to init(); WebGPU ignores it.');
        }

        const resolution = options.resolution ?? this.resolution;
        const autoDensity = options.autoDensity ?? this.autoDensity;
        const canvas = options.canvas ?? DOMAdapter.get().createCanvas();
        const createsSource = !hasCachedCanvasTexture(canvas);

        const renderTarget = this._renderer.renderTarget.getRenderTarget(canvas);
        const source = renderTarget.colorTexture;

        if (!(source instanceof CanvasSource))
        {
            throw new Error('ViewSystem.addView: the target render surface is not canvas-backed');
        }

        // one canvas backs one view: _viewBySource is keyed by source
        const existingView = this._viewBySource.get(source);

        if (existingView)
        {
            // #if _DEBUG
            warn('ViewSystem.addView: that canvas already backs a view. Each view needs its own canvas.');
            // #endif

            return existingView;
        }

        source.autoDensity = autoDensity;

        // WebGPU reads antialias / transparent only when it creates the canvas's gpu render target
        const antialias = options.antialias ?? this.antialias;
        const transparent = options.transparent ?? (this._renderer.background.alpha < 1);

        source.antialias = antialias;
        source.transparent = transparent;

        // a canvas already rendered to has a gpu render target built without these flags; drop it
        // so the next render rebuilds it
        this._renderer.renderTarget.invalidateGpuRenderTarget(renderTarget);

        const releasedSize = createsSource ? this._releasedSizes.get(canvas) : undefined;

        source.resize(releasedSize?.width ?? source.width, releasedSize?.height ?? source.height, resolution);

        const view = new CanvasView({
            canvas,
            source,
            renderTarget,
            isMain: false,
            events: options.events ?? true,
            accessibility: options.accessibility ?? true,
            dom: options.dom ?? true,
            eventFeatures: options.eventFeatures,
        });

        // kept so removeView/destroy can detach it; the user's canvas can outlive the view
        const onSourceDestroy = (): void => this.removeView(view);

        source.once('destroy', onSourceDestroy);
        this._viewDestroyHandlers.set(view, onSourceDestroy);

        if (createsSource) this._createdSources.add(source);

        this._views.push(view);
        this._viewBySource.set(source, view);
        this._renderer.runners.viewAdded.emit(view);

        return view;
    }

    /**
     * Removes a view registered with {@link ViewSystem#addView}
     *
     * Leaves the canvas element where it is. Destroys the canvas's source if {@link ViewSystem#addView}
     * created it, so the renderer stops holding the canvas; a source that already existed, such as one from
     * rendering to the canvas before `addView`, is kept. Does nothing for an unregistered view or the main
     * view, which lives as long as the renderer.
     * @param view - The view to remove.
     * @advanced
     */
    public removeView(view: CanvasView): void
    {
        // only destroy() can tear down the main view: its render target is never released and its
        // EventsTicker listener is removed only there
        if (view.isMain)
        {
            // #if _DEBUG
            warn('ViewSystem.removeView: the main view cannot be removed; it is torn down only by destroy().');
            // #endif

            return;
        }

        const index = this._views.indexOf(view);

        if (index === -1) return;

        this._views.splice(index, 1);
        this._viewBySource.delete(view.source);

        const onSourceDestroy = this._viewDestroyHandlers.get(view);

        if (onSourceDestroy)
        {
            view.source.off('destroy', onSourceDestroy);
            this._viewDestroyHandlers.delete(view);
        }

        // frees the render target but not its CanvasSource
        this._renderer.renderTarget.releaseRenderTarget(view.canvas);
        view.destroy();

        this._renderer.runners.viewRemoved.emit(view);

        // evicts the canvas from getCanvasTexture's module-level cache. A source its owner destroyed
        // gets here through the view's 'destroy' listener, already destroyed
        if (this._createdSources.delete(view.source) && !view.source.destroyed)
        {
            this._releasedSizes.set(view.canvas, { width: view.source.width, height: view.source.height });
            view.source.destroy();
        }
    }

    /**
     * Resolves {@link ViewSystem#activeView} and records the container rendered to it in the view's
     * `lastObjectRendered`
     *
     * Runs before the WebGL back buffer swaps `options.target` in `renderStart`, while the original
     * target is still set.
     * @param options - the options the renderer was called with
     */
    public prerender(options: RenderOptions): void
    {
        const view = options.target ? this.viewForTarget(options.target) : (this._views[0] ?? null);

        if (view) view.lastObjectRendered = options.container;

        this._activeView = view;
    }

    /**
     * Maps a `render()` call's target to a registered view
     *
     * Call it with the target from a `prerender` hook; the back buffer swaps `options.target` in
     * `renderStart`.
     * @param target - The render surface the render targeted.
     * @returns The matching view, or null when the target is not a registered on-screen canvas.
     * @internal
     */
    public viewForTarget(target: RenderSurface): CanvasView | null
    {
        if (target === this.renderTarget)
        {
            return this._views[0] ?? null;
        }

        const source = this._renderer.renderTarget.getRenderTarget(target).colorTexture;

        if (!(source instanceof CanvasSource)) return null;

        return this._viewBySource.get(source) ?? null;
    }

    /**
     * Destroys this System and optionally removes the canvas from the dom.
     * @param {options | false} options - The options for destroying the view, or "false".
     * @example
     * viewSystem.destroy();
     * viewSystem.destroy(true);
     * viewSystem.destroy({ removeView: true });
     */
    public destroy(options: TypeOrBool<ViewSystemDestroyOptions> = false): void
    {
        const removeView = typeof options === 'boolean' ? options : !!options?.removeView;

        if (removeView && this.canvas.parentNode)
        {
            this.canvas.parentNode.removeChild(this.canvas);
        }

        this.texture.source.off('resize', this._updateScreenSize, this);

        TexturePool.removeScreen(this._renderer.uid);
        CanvasPool.removeScreen(this._renderer.uid);

        // lets the per-canvas systems clean up; the users' canvases are not destroyed
        for (let i = this._views.length - 1; i >= 0; i--)
        {
            this._views[i].destroy();
            this._renderer.runners.viewRemoved.emit(this._views[i]);
        }

        this._views.length = 0;
        this._viewBySource.clear();

        // detach: a user-supplied canvas can outlive the renderer
        this._viewDestroyHandlers.forEach((handler, view) => view.source.off('destroy', handler));
        this._viewDestroyHandlers.clear();

        this.texture.destroy();

        // note: don't nullify the element
        //       other systems may need to unbind from it during the destroy iteration (eg. GLContextSystem)
    }

    /**
     * Tells the texture and canvas pools how big this renderer's screen is, in physical pixels, so they
     * can hand out screen sized resources instead of rounding every request up to a power of two. The
     * texture pool is told the resolution as well, to fit textures of other resolutions to the screen.
     */
    private _updateScreenSize(): void
    {
        const { pixelWidth, pixelHeight } = this.texture.source;
        const uid = this._renderer.uid;

        TexturePool.setScreenSize(uid, pixelWidth, pixelHeight, this.resolution);
        CanvasPool.setScreenSize(uid, pixelWidth, pixelHeight);
    }
}
