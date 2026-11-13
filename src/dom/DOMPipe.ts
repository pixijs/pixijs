/* eslint-disable no-restricted-globals */
import { ExtensionType } from '../extensions/Extensions';
import { ViewTracker } from '../rendering/renderers/shared/view/ViewTracker';
import { CanvasObserver } from './CanvasObserver';

import type { InstructionSet } from '../rendering/renderers/shared/instructions/InstructionSet';
import type { RenderPipe } from '../rendering/renderers/shared/instructions/RenderPipe';
import type { RenderOptions } from '../rendering/renderers/shared/system/AbstractRenderer';
import type { CanvasView } from '../rendering/renderers/shared/view/CanvasView';
import type { TrackedViewData } from '../rendering/renderers/shared/view/ViewTracker';
import type { Renderer } from '../rendering/renderers/types';
import type { Container } from '../scene/container/Container';
import type { DOMContainer } from './DOMContainer';

/**
 * The per-canvas DOM overlay tracked by the {@link DOMPipe}
 *
 * There is one for the renderer's main canvas and, under multiView, one for each additional
 * registered canvas, so a DOM element sits over the canvas its scene was rendered to.
 * @internal
 */
interface DOMViewData extends TrackedViewData
{
    /** The container the DOM elements rendered to this canvas are appended to. */
    overlay: HTMLDivElement;
    /** Keeps the overlay aligned with the canvas's page position and scale. */
    observer: CanvasObserver;
    /** The container last rendered to this canvas, which decides the elements this overlay holds */
    rootContainer: Container | null;
}

/**
 * The DOMPipe class is responsible for managing and rendering DOM elements within a PixiJS scene.
 * It maps dom elements to the canvas and ensures they are correctly positioned and visible.
 * @internal
 */
export class DOMPipe implements RenderPipe<DOMContainer>
{
    /**
     * Static property defining the extension type and name for the DOMPipe.
     * This is used to register the DOMPipe with different rendering pipelines.
     */
    public static extension = {
        type: [
            ExtensionType.WebGLPipes,
            ExtensionType.WebGPUPipes,
            ExtensionType.CanvasPipes,
        ],
        name: 'dom',
    } as const;

    private _renderer: Renderer;

    /** Array to keep track of attached DOM elements */
    private readonly _attachedDomElements: DOMContainer[] = [];
    /** The overlay for the main canvas's DOM elements, exposed as `app.domContainerRoot` */
    public readonly _domElement: HTMLDivElement;

    /** Per-canvas overlays, keyed by canvas. */
    private readonly _tracker: ViewTracker<DOMViewData>;

    /** Snapshot of the tracked views, refreshed when one is added or removed */
    private _views: DOMViewData[] = [];

    /**
     * Constructor for the DOMPipe class.
     * @param renderer - The renderer instance that this DOMPipe will be associated with.
     */
    constructor(renderer: Renderer)
    {
        this._renderer = renderer;

        // the main view reuses this as its overlay
        this._domElement = this._createOverlay();

        this._tracker = new ViewTracker<DOMViewData>({
            renderer,
            participates: (view) => view.dom,
            create: (view) => this._createViewData(view),
            destroy: (data) =>
            {
                data.overlay.remove();
                data.observer.destroy();
            },
            onChange: () =>
            {
                this._views = this._tracker.values();
            },
        });

        // prerender records the target before the back buffer can swap it; postrender lays out
        // the elements after everything has rendered
        this._renderer.runners.prerender.add(this);
        this._renderer.runners.postrender.add(this);
        this._renderer.runners.viewAdded.add(this);
        this._renderer.runners.viewRemoved.add(this);
    }

    /**
     * Creates the overlay for a newly added view
     * @param view - The view that was added to the renderer.
     */
    public viewAdded(view: CanvasView): void
    {
        this._tracker.addFromView(view);
    }

    /**
     * Removes the overlay of a removed view
     * @param view - The view that was removed from the renderer.
     */
    public viewRemoved(view: CanvasView): void
    {
        this._tracker.removeView(view);
    }

    /**
     * Adds a renderable DOM container to the list of attached elements.
     * @param domContainer - The DOM container to be added.
     * @param _instructionSet - The instruction set (unused).
     */
    public addRenderable(domContainer: DOMContainer, _instructionSet: InstructionSet): void
    {
        if (!this._attachedDomElements.includes(domContainer))
        {
            this._attachedDomElements.push(domContainer);
        }
    }

    /**
     * Updates a renderable DOM container.
     * @param _domContainer - The DOM container to be updated (unused).
     */
    public updateRenderable(_domContainer: DOMContainer): void
    {
        // Updates happen in postrender
    }

    /**
     * Validates a renderable DOM container.
     * @param _domContainer - The DOM container to be validated (unused).
     * @returns Always returns true as validation is not required.
     */
    public validateRenderable(_domContainer: DOMContainer): boolean
    {
        return true;
    }

    /**
     * Records the overlay this render targets and the container rendered to it, for postrender
     *
     * Texture targets and canvases that opted out of DOM rendering record no overlay.
     * @param options - the options the renderer was called with
     */
    public prerender(options: RenderOptions): void
    {
        this._tracker.setActive(this._renderer.view.activeView, options.container);
    }

    /** Lays out the DOM elements after a render, each over the canvas whose scene contains it */
    public postrender(): void
    {
        const attached = this._attachedDomElements;
        const active = this._tracker.consumeActive();
        const main = this._tracker.mainView;

        for (let i = 0; i < attached.length; i++)
        {
            const domContainer = attached[i];
            const element = domContainer.element;

            // removal from the scene and the element's own visible/renderable flags are current whichever
            // canvas rendered; culling and ancestor visibility (globalDisplayStatus) are checked below
            if (!domContainer.parent || (domContainer.localDisplayStatus & 0b011) !== 0b011)
            {
                element?.remove();
                attached.splice(i, 1);
                i--;
                continue;
            }

            const home = this._homeFor(domContainer);

            if (!home) continue;

            // an added canvas lays out its elements when it renders; until then keep them off other canvases
            if (home !== main && home !== active)
            {
                if (element.parentNode !== home.overlay) element.remove();
                continue;
            }

            if (domContainer.globalDisplayStatus < 0b111)
            {
                element.remove();
                attached.splice(i, 1);
                i--;
                continue;
            }

            if (element.parentNode !== home.overlay)
            {
                element.style.position = 'absolute';
                element.style.pointerEvents = 'auto';
                home.overlay.appendChild(element);
            }

            const wt = domContainer.worldTransform;
            const anchor = domContainer._anchor;
            const ax = domContainer.width * anchor.x;
            const ay = domContainer.height * anchor.y;

            element.style.transformOrigin = `${ax}px ${ay}px`;
            element.style.transform = `matrix(${wt.a}, ${wt.b}, ${wt.c}, ${wt.d}, ${wt.tx - ax}, ${wt.ty - ay})`;
            element.style.opacity = domContainer.groupAlpha.toString();
        }

        this._syncOverlay(main);
        if (active !== main) this._syncOverlay(active);
    }

    /**
     * The view whose overlay holds an element
     *
     * The main canvas when the scene last rendered to it contains the element, otherwise the first added
     * canvas whose scene does. A scene rendered to several canvases therefore keeps each element in one
     * overlay, so focus and iframes survive. An element no canvas's scene contains, such as one in an
     * earlier pass or in a scene rendered to a texture, goes to the main canvas as it does with one canvas.
     * @param domContainer - the container whose element to place
     * @returns the view to hold the element, or `null` when the main canvas opted out of DOM rendering
     */
    private _homeFor(domContainer: DOMContainer): DOMViewData | null
    {
        const tracker = this._tracker;
        const main = tracker.mainView;

        if (main && tracker.contains(main, domContainer)) return main;

        const views = this._views;

        for (let i = 0; i < views.length; i++)
        {
            const view = views[i];

            if (view !== main && tracker.contains(view, domContainer)) return view;
        }

        return main;
    }

    /**
     * Takes an empty overlay off the page, or attaches one that holds elements next to its canvas
     * @param view - the view whose overlay to sync, if any
     */
    private _syncOverlay(view: DOMViewData | null): void
    {
        if (!view) return;

        if (view.overlay.childElementCount === 0)
        {
            view.overlay.remove();
        }
        else
        {
            view.observer.ensureAttached();
        }
    }

    /**
     * Builds the overlay and observer for a view; the main view reuses `_domElement`
     * @param view - the view to build an overlay for
     * @returns the tracked data for the view
     */
    private _createViewData(view: CanvasView): DOMViewData
    {
        const overlay = view.isMain ? this._domElement : this._createOverlay();
        const source = view.isMain ? null : view.source;
        const data: DOMViewData = {
            overlay,
            observer: new CanvasObserver({
                domElement: overlay,
                renderer: this._renderer,
                source: source ?? undefined,
            }),
            rootContainer: null,
        };

        return data;
    }

    /** Creates an absolutely positioned, click-through overlay container. */
    private _createOverlay(): HTMLDivElement
    {
        const overlay = document.createElement('div');

        overlay.style.position = 'absolute';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.pointerEvents = 'none';
        overlay.style.zIndex = '1000';

        return overlay;
    }

    /** Destroys the DOMPipe, removing all attached DOM elements and cleaning up resources. */
    public destroy(): void
    {
        this._renderer.runners.prerender.remove(this);
        this._renderer.runners.postrender.remove(this);
        this._renderer.runners.viewAdded.remove(this);
        this._renderer.runners.viewRemoved.remove(this);

        for (let i = 0; i < this._attachedDomElements.length; i++)
        {
            this._attachedDomElements[i].element?.remove();
        }
        this._attachedDomElements.length = 0;

        this._tracker.destroyAll();

        this._renderer = null;
    }
}
