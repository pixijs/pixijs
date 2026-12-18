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
    /** The container the DOM elements rendered to this canvas are appended to, created on first use */
    overlay: HTMLDivElement | null;
    /** Keeps the overlay aligned with the canvas's page position and scale, created with the first element */
    observer: CanvasObserver | null;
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
    /** The overlay for the main canvas's DOM elements, created on first use */
    private _domElement: HTMLDivElement = null;

    /** Per-canvas overlays, keyed by canvas. */
    private readonly _tracker: ViewTracker<DOMViewData>;

    /**
     * Constructor for the DOMPipe class.
     * @param renderer - The renderer instance that this DOMPipe will be associated with.
     */
    constructor(renderer: Renderer)
    {
        this._renderer = renderer;

        this._tracker = new ViewTracker<DOMViewData>({
            renderer,
            participates: (view) => view.dom,
            // a renderer that never renders a DOMContainer builds no overlay and observes no canvas
            create: (view) => ({ canvasView: view, overlay: view.isMain ? this._domElement : null, observer: null }),
            destroy: (data) =>
            {
                data.overlay?.remove();
                data.observer?.destroy();
            },
        });

        this._renderer.runners.postrender.add(this);
        this._renderer.runners.viewAdded.add(this);
        this._renderer.runners.viewRemoved.add(this);
    }

    /** The overlay for the main canvas's DOM elements, exposed as `app.domContainerRoot` and created on first use */
    public get domElement(): HTMLDivElement
    {
        if (!this._domElement)
        {
            this._domElement = this._createOverlay();

            const main = this._tracker.mainView;

            if (main) main.overlay = this._domElement;
        }

        return this._domElement;
    }

    /**
     * Tracks a newly added view; its overlay is created when an element is first placed on it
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
     * Lays out the DOM elements after a render, each over the canvas whose scene contains it
     * @param options - the options the renderer was called with
     */
    public postrender(options: RenderOptions): void
    {
        const attached = this._attachedDomElements;
        const main = this._tracker.mainView;
        const target = this._renderer.view.activeView;
        // no overlay for a texture target or a canvas that opted out of DOM rendering
        const active = target && this._tracker.get(target.canvas);
        // a texture can be shown on the main canvas, so a texture render counts as a main render
        const adoptRoot = !target || target.isMain ? options.container : null;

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

            const home = this._homeFor(domContainer, adoptRoot);

            if (!home)
            {
                // stays in the list: a scene that renders again unchanged doesn't call addRenderable
                element.remove();
                continue;
            }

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

            const overlay = this._overlayOf(home);

            if (element.parentNode !== overlay)
            {
                element.style.position = 'absolute';
                element.style.pointerEvents = 'auto';
                overlay.appendChild(element);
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
     * overlay, so focus and iframes survive.
     *
     * An element no canvas's scene contains, such as one in an earlier pass or in a scene rendered to a
     * texture, stays on the main canvas as it does with one canvas. It only joins the main canvas from a
     * render to the main canvas or to a texture, so a scene left by a removed view, or rendered only to a
     * view that opted out of DOM rendering, keeps its elements off the page.
     * @param domContainer - the container whose element to place
     * @param adoptRoot - the container this render drew to the main canvas or to a texture, if any
     * @returns the view to hold the element, or `null` when it belongs on no canvas
     */
    private _homeFor(domContainer: DOMContainer, adoptRoot: Container | null): DOMViewData | null
    {
        const tracker = this._tracker;
        const main = tracker.mainView;

        if (tracker.contains(main, domContainer)) return main;

        const views = tracker.list;

        for (let i = 0; i < views.length; i++)
        {
            const view = views[i];

            if (view !== main && tracker.contains(view, domContainer)) return view;
        }

        if (main.overlay && domContainer.element.parentNode === main.overlay) return main;

        for (let node: Container = domContainer; node; node = node.parent)
        {
            if (node === adoptRoot) return main;
        }

        return null;
    }

    /**
     * Takes an empty overlay off the page, or attaches one that holds elements next to its canvas
     * @param view - the view whose overlay to sync, if any
     */
    private _syncOverlay(view: DOMViewData | null): void
    {
        const overlay = view?.overlay;

        if (!overlay) return;

        if (!overlay.childElementCount)
        {
            if (overlay.parentNode) overlay.remove();

            return;
        }

        view.observer ??= new CanvasObserver({ domElement: overlay, source: view.canvasView.source });
        view.observer.ensureAttached();
    }

    /**
     * The overlay of a view, created on first use; the main view's is {@link DOMPipe#domElement}
     * @param view - the view whose overlay to get
     */
    private _overlayOf(view: DOMViewData): HTMLDivElement
    {
        view.overlay ??= view.canvasView.isMain ? this.domElement : this._createOverlay();

        return view.overlay;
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
        this._renderer.runners.postrender.remove(this);
        this._renderer.runners.viewAdded.remove(this);
        this._renderer.runners.viewRemoved.remove(this);

        for (let i = 0; i < this._attachedDomElements.length; i++)
        {
            this._attachedDomElements[i].element?.remove();
        }
        this._attachedDomElements.length = 0;

        this._tracker.destroyAll();

        this._domElement?.remove();
        this._domElement = null;
        this._renderer = null;
    }
}
