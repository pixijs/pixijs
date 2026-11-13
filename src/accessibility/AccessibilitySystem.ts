/* eslint-disable no-restricted-globals */
import { CanvasObserver } from '../dom/CanvasObserver';
import { FederatedEvent } from '../events/FederatedEvent';
import { ExtensionType } from '../extensions/Extensions';
import { type TrackedViewData, ViewTracker } from '../rendering/renderers/shared/view/ViewTracker';
import { isMobile } from '../utils/browser/isMobile';
import { removeItems } from '../utils/data/removeItems';
import { warn } from '../utils/logging/warn';
import { type AccessibleHTMLElement } from './accessibilityTarget';

import type { Rectangle } from '../maths/shapes/Rectangle';
import type { RenderOptions } from '../rendering/renderers/shared/system/AbstractRenderer';
import type { System } from '../rendering/renderers/shared/system/System';
import type { CanvasSource } from '../rendering/renderers/shared/texture/sources/CanvasSource';
import type { CanvasView } from '../rendering/renderers/shared/view/CanvasView';
import type { Renderer } from '../rendering/renderers/types';
import type { Container } from '../scene/container/Container';
import type { isMobileResult } from '../utils/browser/isMobile';

/**
 * The per-canvas accessibility state tracked by the {@link AccessibilitySystem}
 *
 * There is one for the renderer's main canvas and, under multiView, one for each additional
 * registered canvas. Each has its own overlay, child list and div pools, so rendering one canvas
 * never removes divs another canvas still renders. A div stays in its overlay while that canvas's
 * scene contains its object. `div` and `observer` stay `null` until accessibility activates.
 * @internal
 */
interface AccessibilityViewData extends TrackedViewData
{
    /** The canvas view this overlay belongs to. */
    canvasView: CanvasView;
    /** The canvas this overlay sits over. */
    element: HTMLCanvasElement;
    /** The overlay container the accessible divs are appended to, kept in sync with the canvas. */
    div: HTMLElement | null;
    /** Keeps the overlay div aligned with the canvas's page position and scale. */
    observer: CanvasObserver | null;
    /** The accessible containers currently overlaid for this canvas. */
    children: Container[];
    /** Recyclable divs keyed by accessible element type. */
    pools: Record<string, AccessibleHTMLElement[]>;
    /** Per-canvas throttle timestamp for android div updates. */
    androidUpdateCount: number;
    /** The canvas source backing the element (null for the main view, which follows the renderer). */
    source: CanvasSource | null;
    /** The container last rendered to this canvas; the scene graph walked for accessible objects. */
    rootContainer: Container | null;
}

/** @ignore */
const KEY_CODE_TAB = 9;

const DIV_TOUCH_SIZE = 100;
const DIV_TOUCH_POS_X = 0;
const DIV_TOUCH_POS_Y = 0;
const DIV_TOUCH_ZINDEX = 2;

const DIV_HOOK_SIZE = 1;
const DIV_HOOK_POS_X = -1000;
const DIV_HOOK_POS_Y = -1000;
const DIV_HOOK_ZINDEX = 2;

/**
 * Initialisation options for the accessibility system when used with an Application.
 * @category accessibility
 * @advanced
 */
export interface AccessibilitySystemOptions
{
    /** Options for the accessibility system */
    accessibilityOptions?: AccessibilityOptions;
}

/**
 * The options for the accessibility system.
 * @category accessibility
 * @advanced
 */
export interface AccessibilityOptions
{
    /** Whether to enable accessibility features on initialization instead of waiting for tab key */
    enabledByDefault?: boolean;
    /** Whether to visually show the accessibility divs for debugging */
    debug?: boolean;
    /** Whether to allow tab key press to activate accessibility features */
    activateOnTab?: boolean;
    /** Whether to deactivate accessibility when mouse moves */
    deactivateOnMouseMove?: boolean;
}

/**
 * The Accessibility system provides screen reader and keyboard navigation support for PixiJS content.
 * It creates an accessible DOM layer over the canvas that can be controlled programmatically or through user interaction.
 *
 * By default, the system activates when users press the tab key. This behavior can be customized through options:
 * ```js
 * const app = new Application({
 *     accessibilityOptions: {
 *     // Enable immediately instead of waiting for tab
 *     enabledByDefault: true,
 *     // Disable tab key activation
 *     activateOnTab: false,
 *     // Show/hide accessibility divs
 *     debug: false,
 *     // Prevent accessibility from being deactivated when mouse moves
 *     deactivateOnMouseMove: false,
 * }
 * });
 * ```
 *
 * The system can also be controlled programmatically by accessing the `renderer.accessibility` property:
 * ```js
 * app.renderer.accessibility.setAccessibilityEnabled(true);
 * ```
 *
 * To make individual containers accessible:
 * ```js
 * container.accessible = true;
 * ```
 * There are several properties that can be set on a Container to control its accessibility which can
 * be found here: {@link AccessibleOptions}.
 * @category accessibility
 * @standard
 */
export class AccessibilitySystem implements System<AccessibilitySystemOptions>
{
    /** @ignore */
    public static extension = {
        type: [
            ExtensionType.WebGLSystem,
            ExtensionType.WebGPUSystem,
        ],
        name: 'accessibility',
    } as const;

    /**
     * The default options used by the system.
     * You can set these before initializing the {@link Application} to change the default behavior.
     * @example
     * ```js
     * import { AccessibilitySystem } from 'pixi.js';
     *
     * AccessibilitySystem.defaultOptions.enabledByDefault = true;
     *
     * const app = new Application()
     * app.init()
     * ```
     */
    public static defaultOptions: AccessibilityOptions = {
        /**
         * Whether to enable accessibility features on initialization
         * @default false
         */
        enabledByDefault: false,
        /**
         * Whether to visually show the accessibility divs for debugging
         * @default false
         */
        debug: false,
        /**
         * Whether to activate accessibility when tab key is pressed
         * @default true
         */
        activateOnTab: true,
        /**
         * Whether to deactivate accessibility when mouse moves
         * @default true
         */
        deactivateOnMouseMove: true,
    };

    /** Whether accessibility divs are visible for debugging */
    public debug = false;

    /** Whether to activate on tab key press */
    private _activateOnTab = true;

    /** Whether to deactivate accessibility when mouse moves */
    private _deactivateOnMouseMove = true;

    /**
     * The renderer this accessibility manager works for.
     * @type {WebGLRenderer|WebGPURenderer}
     */
    private _renderer: Renderer;

    /** Internal variable, see isActive getter. */
    private _isActive = false;

    /** Internal variable, see isMobileAccessibility getter. */
    private _isMobileAccessibility = false;

    /** Button element for handling touch hooks. */
    private _hookDiv: HTMLElement | null;

    /** Per-canvas overlay state for the main canvas and each additional registered canvas. */
    private readonly _tracker: ViewTracker<AccessibilityViewData>;

    /** The view each overlay div belongs to, to find the view an accessible div sits in */
    private readonly _overlayViews: WeakMap<Node, AccessibilityViewData> = new WeakMap();

    /** Counts scene walks across every view, so one view's stamp on a container never matches another's walk */
    private _renderId = 0;

    /**  The frequency to update the div elements. */
    private readonly _androidUpdateFrequency = 500; // 2fps

    /** Bound function references for proper event listener removal */
    private _boundOnKeyDown: (e: KeyboardEvent) => void = this._onKeyDown.bind(this);
    private _boundOnMouseMove: (e: MouseEvent) => void = this._onMouseMove.bind(this);

    // eslint-disable-next-line jsdoc/require-param
    /**
     * @param {WebGLRenderer|WebGPURenderer} renderer - A reference to the current renderer
     */
    constructor(renderer: Renderer, private readonly _mobileInfo: isMobileResult = isMobile)
    {
        this._hookDiv = null;

        if (_mobileInfo.tablet || _mobileInfo.phone)
        {
            this._createTouchHook();
        }

        this._renderer = renderer;

        this._tracker = new ViewTracker<AccessibilityViewData>({
            renderer,
            participates: (view) => view.accessibility,
            create: (view) => this._createView(view),
            destroy: (data) => this._teardownView(data, true),
        });
    }

    /**
     * Value of `true` if accessibility is currently active and accessibility layers are showing.
     * @type {boolean}
     * @readonly
     */
    get isActive(): boolean
    {
        return this._isActive;
    }

    /**
     * Value of `true` if accessibility is enabled for touch devices.
     * @type {boolean}
     * @readonly
     */
    get isMobileAccessibility(): boolean
    {
        return this._isMobileAccessibility;
    }

    /**
     * Button element for handling touch hooks.
     * @readonly
     */
    get hookDiv()
    {
        return this._hookDiv;
    }

    /**
     * The DOM element that sits over the renderer's main canvas and holds its accessible divs
     *
     * Under multiView, each additional canvas gets its own overlay, which is not exposed.
     * @readonly
     */
    get div()
    {
        return this._tracker.mainView?.div ?? null;
    }

    /**
     * Creates the touch hooks.
     * @private
     */
    private _createTouchHook(): void
    {
        const hookDiv = document.createElement('button');

        hookDiv.style.width = `${DIV_HOOK_SIZE}px`;
        hookDiv.style.height = `${DIV_HOOK_SIZE}px`;
        hookDiv.style.position = 'absolute';
        hookDiv.style.top = `${DIV_HOOK_POS_X}px`;
        hookDiv.style.left = `${DIV_HOOK_POS_Y}px`;
        hookDiv.style.zIndex = DIV_HOOK_ZINDEX.toString();
        hookDiv.style.backgroundColor = '#FF0000';
        hookDiv.title = 'select to enable accessibility for this content';

        hookDiv.addEventListener('focus', () =>
        {
            this._isMobileAccessibility = true;
            this._activate();
            this._destroyTouchHook();
        });

        document.body.appendChild(hookDiv);
        this._hookDiv = hookDiv;
    }

    /**
     * Destroys the touch hooks.
     * @private
     */
    private _destroyTouchHook(): void
    {
        if (!this._hookDiv)
        {
            return;
        }
        document.body.removeChild(this._hookDiv);
        this._hookDiv = null;
    }

    /**
     * Registers a canvas view for accessibility
     *
     * The renderer emits this for its main canvas during init and for every canvas passed to
     * {@link AbstractRenderer#addView}. A view added while accessibility is inactive gets its
     * overlay on the next activation.
     * @param view - the canvas view that was added
     * @ignore
     */
    public viewAdded(view: CanvasView): void
    {
        if (!view.accessibility) return;

        const data = this._tracker.addFromView(view);

        if (!data) return;

        // a main view added after activation misses the attach and hook setup _activate does
        if (view.isMain && this._isActive)
        {
            data.observer?.ensureAttached();
            this._initAccessibilitySetup();
        }
    }

    /**
     * Removes a canvas view from accessibility and tears down its overlay
     *
     * The renderer emits this when a view's canvas source is destroyed or
     * {@link AbstractRenderer#removeView} is called.
     * @param view - the canvas view that was removed
     * @ignore
     */
    public viewRemoved(view: CanvasView): void
    {
        this._tracker.removeView(view);
    }

    /**
     * Activating will cause the Accessibility layer to be shown.
     * This is called when a user presses the tab key.
     * @private
     */
    private _activate(): void
    {
        if (this._isActive)
        {
            return;
        }

        this._isActive = true;

        // views are already registered through viewAdded; only their overlay DOM is built here
        for (const data of this._tracker.values())
        {
            this._buildOverlay(data);
        }

        // The keydown listener is registered in init because it has to fire while the layer is inactive.
        if (this._deactivateOnMouseMove)
        {
            globalThis.document.addEventListener('mousemove', this._boundOnMouseMove, true);
        }

        // Check if canvas is in DOM
        const canvas = this._renderer.view.canvas;

        if (!canvas.parentNode)
        {
            const observer = new MutationObserver(() =>
            {
                if (canvas.parentNode)
                {
                    observer.disconnect();

                    // Add to DOM
                    this._tracker.mainView?.observer?.ensureAttached();
                    // Only start the postrender runner after div is ready
                    this._initAccessibilitySetup();
                }
            });

            observer.observe(document.body, { childList: true, subtree: true });
        }
        else
        {
            // Add to DOM
            this._tracker.mainView?.observer?.ensureAttached();
            // Div is ready, initialize accessibility
            this._initAccessibilitySetup();
        }
    }

    // New method to handle initialization after div is ready
    private _initAccessibilitySetup(): void
    {
        // prerender resolves the target view before the back buffer can swap it; postrender then
        // walks that view's scene and lays out its overlay
        this._renderer.runners.prerender.add(this);
        this._renderer.runners.postrender.add(this);

        // Force an initial update of accessible objects
        if (this._renderer.lastObjectRendered && this._tracker.mainView)
        {
            this._updateView(this._tracker.mainView);
        }
    }

    /**
     * Builds a view's overlay div and the {@link CanvasObserver} that keeps it aligned with the canvas
     *
     * No-op if the overlay already exists. Secondary views attach right away; `_activate` attaches
     * the main view once its canvas is in the DOM.
     * @param data - the tracked view to build an overlay for
     */
    private _buildOverlay(data: AccessibilityViewData): void
    {
        if (data.div) return;

        const div = document.createElement('div');

        div.style.position = 'absolute';
        div.style.top = `${DIV_TOUCH_POS_X}px`;
        div.style.left = `${DIV_TOUCH_POS_Y}px`;
        div.style.pointerEvents = 'none';
        div.style.zIndex = DIV_TOUCH_ZINDEX.toString();

        data.div = div;
        this._overlayViews.set(div, data);
        data.observer = new CanvasObserver({
            domElement: div,
            renderer: this._renderer,
            source: data.source ?? undefined,
        });

        if (data.canvasView.isMain) return;

        data.observer.ensureAttached();
    }

    /**
     * Builds the tracked data for a newly added view, and its overlay if accessibility is active
     * @param canvasView - the canvas view the overlay belongs to
     * @returns the tracked view data for the canvas
     */
    private _createView(canvasView: CanvasView): AccessibilityViewData
    {
        const source = canvasView.isMain ? null : canvasView.source;

        const data: AccessibilityViewData = {
            canvasView,
            element: canvasView.canvas as HTMLCanvasElement,
            div: null,
            observer: null,
            children: [],
            pools: {},
            androidUpdateCount: 0,
            source,
            rootContainer: null,
        };

        if (this._isActive)
        {
            this._buildOverlay(data);
        }

        return data;
    }

    /**
     * Deactivates the accessibility system. Removes listeners and accessibility elements.
     * @private
     */
    private _deactivate(): void
    {
        if (!this._isActive || this._isMobileAccessibility)
        {
            return;
        }

        this._isActive = false;

        // The keydown listener stays registered so that tab can reactivate the layer.
        globalThis.document.removeEventListener('mousemove', this._boundOnMouseMove, true);

        this._renderer.runners.prerender.remove(this);
        this._renderer.runners.postrender.remove(this);
        this._tracker.clearActive();

        // views stay registered so they rebuild on the next activation; the main view keeps its
        // div and observer for reuse, secondary views drop theirs
        for (const view of this._tracker.values())
        {
            this._teardownView(view, view !== this._tracker.mainView);
        }
    }

    /**
     * Detaches a view's overlay and recycles its accessible state. When `full` the observer and div
     * are destroyed too; otherwise they are kept detached for reuse (the main view across reactivation).
     * @param view - the view to tear down
     * @param full - whether to also destroy the observer and drop the div
     */
    private _teardownView(view: AccessibilityViewData, full: boolean): void
    {
        for (const child of view.children)
        {
            child._accessibleDiv?.parentNode?.removeChild(child._accessibleDiv);
            child._accessibleDiv = null;
            child._accessibleActive = false;
        }
        view.children.length = 0;

        for (const accessibleType in view.pools)
        {
            view.pools[accessibleType].forEach((div) => div.parentNode?.removeChild(div));
        }
        view.pools = {};

        view.div?.parentNode?.removeChild(view.div);
        view.rootContainer = null;
        // keep view.source: _buildOverlay needs it on reactivation, or a secondary view's
        // observer would track the main canvas

        if (full)
        {
            view.observer?.destroy();
            view.observer = null;
            view.div = null;
        }
    }

    /**
     * This recursive function will run through the scene graph and add any new accessible objects to the DOM layer.
     * @private
     * @param {Container} container - The Container to check.
     * @param view - the overlay view the accessible objects belong to
     */
    private _updateAccessibleObjects(container: Container, view: AccessibilityViewData): void
    {
        if (!container.visible || !container.accessibleChildren)
        {
            return;
        }

        // Separate check for accessibility without requiring interactivity
        if (container.accessible)
        {
            if (!container._accessibleActive)
            {
                this._addChild(container, view);
            }
            else
            {
                const owner = this._viewForDiv(container._accessibleDiv);

                // another canvas keeps the div while its scene still contains the object, so a scene
                // rendered to two canvases doesn't move it every frame
                if (owner && owner !== view && !this._tracker.contains(owner, container))
                {
                    this._moveChild(container, owner, view);
                }
            }

            // harmless on a container another view keeps: that view restamps it when it walks
            container._renderId = this._renderId;
        }

        const children = container.children;

        if (children)
        {
            for (let i = 0; i < children.length; i++)
            {
                this._updateAccessibleObjects(children[i] as Container, view);
            }
        }
    }

    /**
     * Runner init called, view is available at this point.
     * @ignore
     */
    public init(options?: AccessibilitySystemOptions): void
    {
        // Ensure we have the accessibilityOptions object
        const defaultOpts = AccessibilitySystem.defaultOptions;
        const mergedOptions = {
            accessibilityOptions: {
                ...defaultOpts,
                ...(options?.accessibilityOptions || {})
            }
        };

        this.debug = mergedOptions.accessibilityOptions.debug;
        this._activateOnTab = mergedOptions.accessibilityOptions.activateOnTab;
        this._deactivateOnMouseMove = mergedOptions.accessibilityOptions.deactivateOnMouseMove;

        if (this._activateOnTab)
        {
            globalThis.addEventListener('keydown', this._boundOnKeyDown, false);
        }

        // pick up views registered before this system subscribed to viewAdded
        for (const view of this._renderer.view.views)
        {
            this.viewAdded(view);
        }

        if (mergedOptions.accessibilityOptions.enabledByDefault)
        {
            this._activate();
        }

        // a system is auto-added to every runner whose method it implements; stay off the render
        // hooks until _initAccessibilitySetup adds them on activation
        this._renderer.runners.prerender.remove(this);
        this._renderer.runners.postrender.remove(this);
    }

    /**
     * Updates the accessibility layer during rendering.
     * - Removes divs for containers no longer in the scene
     * - Updates the position and dimensions of the root div
     * - Updates positions of active accessibility divs
     * Only fires while the accessibility system is active.
     * @ignore
     */
    public postrender(): void
    {
        // null when this render targeted a texture or a canvas that opted out of accessibility
        const view = this._tracker.consumeActive();

        if (!view) return;

        /* On Android default web browser, tab order seems to be calculated by position rather than tabIndex,
        *  moving buttons can cause focus to flicker between two buttons making it hard/impossible to navigate,
        *  so I am just running update every half a second, seems to fix it.
        */
        const now = performance.now();

        if (this._mobileInfo.android.device && now < view.androidUpdateCount)
        {
            return;
        }

        view.androidUpdateCount = now + this._androidUpdateFrequency;

        this._updateView(view);
    }

    /**
     * Records the view this render targets and the container rendered to it, for
     * {@link AccessibilitySystem#postrender}
     *
     * Runs in prerender because the back buffer can swap `options.target` during renderStart.
     * @param options - the options the renderer was called with
     * @ignore
     */
    public prerender(options: RenderOptions): void
    {
        this._tracker.setActive(this._renderer.view.activeView, options.container);
    }

    /**
     * Walks a view's scene graph, syncs its accessible divs (adding new ones, recycling stale ones),
     * and repositions them over the view's canvas.
     * @param view - the overlay view to update
     */
    private _updateView(view: AccessibilityViewData): void
    {
        const root = this._tracker.rootFor(view);

        this._renderId++;

        if (root)
        {
            this._updateAccessibleObjects(root, view);
        }

        // Remove any containers that weren't updated this frame
        for (let i = view.children.length - 1; i >= 0; i--)
        {
            const child = view.children[i];

            if (child._renderId !== this._renderId)
            {
                // Container was removed, clean up its accessibility div
                if (child._accessibleDiv && child._accessibleDiv.parentNode)
                {
                    child._accessibleDiv.parentNode.removeChild(child._accessibleDiv);

                    const pool = this._getPool(child.accessibleType, view);

                    pool.push(child._accessibleDiv);
                    child._accessibleDiv = null;
                }
                child._accessibleActive = false;
                removeItems(view.children, i, 1);
            }
        }

        // Ensure the overlay is attached to the same parent as its canvas
        view.observer?.ensureAttached();

        // Update positions of existing divs
        for (let i = 0; i < view.children.length; i++)
        {
            const child = view.children[i];

            if (!child._accessibleActive || !child._accessibleDiv)
            {
                continue;
            }

            // Only update position-related properties
            const div = child._accessibleDiv;
            const hitArea = (child.hitArea || child.getBounds().rectangle) as Rectangle;

            if (child.hitArea)
            {
                const wt = child.worldTransform;

                div.style.left = `${(wt.tx + (hitArea.x * wt.a))}px`;
                div.style.top = `${(wt.ty + (hitArea.y * wt.d))}px`;
                div.style.width = `${hitArea.width * wt.a}px`;
                div.style.height = `${hitArea.height * wt.d}px`;
            }
            else
            {
                this._capHitArea(hitArea, view);
                div.style.left = `${hitArea.x}px`;
                div.style.top = `${hitArea.y}px`;
                div.style.width = `${hitArea.width}px`;
                div.style.height = `${hitArea.height}px`;
            }
        }
    }

    /**
     * private function that will visually add the information to the
     * accessibility div
     * @param {HTMLElement} div -
     */
    private _updateDebugHTML(div: AccessibleHTMLElement): void
    {
        div.innerHTML = `type: ${div.type}</br> title : ${div.title}</br> tabIndex: ${div.tabIndex}`;
    }

    /**
     * Adjust the hit area based on the bounds of a display object
     * @param {Rectangle} hitArea - Bounds of the child
     * @param view - the overlay view whose canvas dimensions bound the hit area
     */
    private _capHitArea(hitArea: Rectangle, view: AccessibilityViewData): void
    {
        if (hitArea.x < 0)
        {
            hitArea.width += hitArea.x;
            hitArea.x = 0;
        }

        if (hitArea.y < 0)
        {
            hitArea.height += hitArea.y;
            hitArea.y = 0;
        }

        // a secondary view clamps to its own canvas's logical size
        const { width: viewWidth, height: viewHeight } = view.source ?? this._renderer;

        if (hitArea.x + hitArea.width > viewWidth)
        {
            hitArea.width = viewWidth - hitArea.x;
        }

        if (hitArea.y + hitArea.height > viewHeight)
        {
            hitArea.height = viewHeight - hitArea.y;
        }
    }

    /**
     * Creates or reuses a div element for a Container and adds it to the accessibility layer.
     * Sets up ARIA attributes, event listeners, and positioning based on the container's properties.
     * @private
     * @param {Container} container - The child to make accessible.
     * @param view - the overlay view the child belongs to
     */
    private _addChild<T extends Container>(container: T, view: AccessibilityViewData = this._tracker.mainView): void
    {
        const pool = this._getPool(container.accessibleType, view);

        let div = pool.pop();

        if (div)
        {
            /*
             * Reset these properties so we don't have outdated metadata.
             * It was possible to end up with:
             * - the old tabIndex if container.interactive is false
             * - the old aria-label if container.accessibleHint is not set
             */
            div.innerHTML = '';
            div.removeAttribute('title');
            div.removeAttribute('aria-label');
            div.tabIndex = 0;
        }
        else
        {
            if (container.accessibleType === 'button')
            {
                div = document.createElement('button');
                // hide the text like the non-button cssText does; debug mode keeps it visible
                if (!this.debug)
                {
                    div.style.color = 'transparent';
                }
            }
            else
            {
                div = document.createElement(container.accessibleType);
                div.style.cssText = `
                        color: transparent;
                        pointer-events: none;
                        padding: 0;
                        margin: 0;
                        border: 0;
                        outline: 0;
                        background: transparent;
                        box-sizing: border-box;
                        user-select: none;
                        -webkit-user-select: none;
                        -moz-user-select: none;
                        -ms-user-select: none;
                    `;
            }
            div.style.width = `${DIV_TOUCH_SIZE}px`;
            div.style.height = `${DIV_TOUCH_SIZE}px`;
            div.style.backgroundColor = this.debug ? 'rgba(255,255,255,0.5)' : 'transparent';
            div.style.position = 'absolute';
            div.style.zIndex = DIV_TOUCH_ZINDEX.toString();
            div.style.borderStyle = 'none';

            // ARIA attributes ensure that button title and hint updates are announced properly
            if (navigator.userAgent.toLowerCase().includes('chrome'))
            {
                // Chrome doesn't need aria-live to work as intended; in fact it just gets more confused.
                div.setAttribute('aria-live', 'off');
            }
            else
            {
                div.setAttribute('aria-live', 'polite');
            }

            if (navigator.userAgent.match(/rv:.*Gecko\//))
            {
                // FireFox needs this to announce only the new button name
                div.setAttribute('aria-relevant', 'additions');
            }
            else
            {
                // required by IE, other browsers don't much care
                div.setAttribute('aria-relevant', 'text');
            }

            div.addEventListener('click', this._onClick.bind(this));
            div.addEventListener('focus', this._onFocus.bind(this));
            div.addEventListener('focusout', this._onFocusOut.bind(this));
        }

        // set pointer events
        div.style.pointerEvents = container.accessiblePointerEvents;
        // set the type, this defaults to button!
        div.type = container.accessibleType;

        // must run after the pool reset above, which clears innerHTML
        if (container.accessibleText)
        {
            div.innerText = container.accessibleText;
        }

        if (container.accessibleTitle && container.accessibleTitle !== null)
        {
            div.title = container.accessibleTitle;
        }
        else if (!container.accessibleHint
            || container.accessibleHint === null)
        {
            div.title = `container ${container.tabIndex}`;
        }

        if (container.accessibleHint
            && container.accessibleHint !== null)
        {
            div.setAttribute('aria-label', container.accessibleHint);
        }

        if (container.interactive)
        {
            div.tabIndex = container.tabIndex;
        }
        else
        {
            // reset tabIndex back to 0 in case this div instance was pulled from the pool and already had a value
            div.tabIndex = 0;
        }

        if (this.debug)
        {
            this._updateDebugHTML(div);
        }

        container._accessibleActive = true;
        container._accessibleDiv = div;
        div.container = container;

        view.children.push(container);
        // only called while active, so the overlay exists
        view.div!.appendChild(container._accessibleDiv);
    }

    /**
     * Dispatch events with the EventSystem, scoped to the canvas the accessible div belongs to.
     * @param e
     * @param type
     * @private
     */
    private _dispatchEvent(e: UIEvent, type: string[]): void
    {
        const div = e.target as AccessibleHTMLElement;
        const { container: target } = div;
        const events = this._renderer.events;
        const view = this._viewForDiv(div);

        // a canvas that opted out of events has no boundary of its own; don't fall back to the main one
        if (view && !view.canvasView.events)
        {
            // #if _DEBUG
            warn('[AccessibilitySystem]: accessible-div event ignored, its view opted out of events');
            // #endif

            return;
        }

        // a div outside any overlay (no view) routes to the main canvas
        const element = view?.element;
        const boundary = events.boundaryForElement(element);
        const event: FederatedEvent = Object.assign(new FederatedEvent(boundary), { target });

        boundary.rootTarget = events.rootTargetForElement(element);
        type.forEach((type) => boundary.dispatchEvent(event, type));
    }

    /**
     * Finds the overlay view an accessible div belongs to, by the overlay it is parented to.
     * @param div - the accessible div to look up
     */
    private _viewForDiv(div: AccessibleHTMLElement): AccessibilityViewData | undefined
    {
        return div.parentNode ? this._overlayViews.get(div.parentNode) : undefined;
    }

    /**
     * Moves an accessible container's div from one view's overlay to another's
     * @param container - the accessible container to move
     * @param from - the view whose overlay holds the div
     * @param to - the view taking the div
     */
    private _moveChild(container: Container, from: AccessibilityViewData, to: AccessibilityViewData): void
    {
        removeItems(from.children, from.children.indexOf(container), 1);
        to.children.push(container);
        to.div!.appendChild(container._accessibleDiv);
    }

    /**
     * Maps the div button press to pixi's EventSystem (click)
     * @private
     * @param {MouseEvent} e - The click event.
     */
    private _onClick(e: MouseEvent): void
    {
        this._dispatchEvent(e, ['click', 'pointertap', 'tap']);
    }

    /**
     * Maps the div focus events to pixi's EventSystem (mouseover)
     * @private
     * @param {FocusEvent} e - The focus event.
     */
    private _onFocus(e: FocusEvent): void
    {
        if (!(e.target as Element).getAttribute('aria-live'))
        {
            (e.target as Element).setAttribute('aria-live', 'assertive');
        }

        this._dispatchEvent(e, ['mouseover']);
    }

    /**
     * Maps the div focus events to pixi's EventSystem (mouseout)
     * @private
     * @param {FocusEvent} e - The focusout event.
     */
    private _onFocusOut(e: FocusEvent): void
    {
        if (!(e.target as Element).getAttribute('aria-live'))
        {
            (e.target as Element).setAttribute('aria-live', 'polite');
        }

        this._dispatchEvent(e, ['mouseout']);
    }

    /**
     * Is called when a key is pressed
     * @private
     * @param {KeyboardEvent} e - The keydown event.
     */
    private _onKeyDown(e: KeyboardEvent): void
    {
        if (e.keyCode !== KEY_CODE_TAB || !this._activateOnTab)
        {
            return;
        }

        this._activate();
    }

    /**
     * Is called when the mouse moves across the renderer element
     * @private
     * @param {MouseEvent} e - The mouse event.
     */
    private _onMouseMove(e: MouseEvent): void
    {
        if (e.movementX === 0 && e.movementY === 0)
        {
            return;
        }

        this._deactivate();
    }

    /**
     * Destroys the accessibility system. Removes all elements and listeners.
     * > [!IMPORTANT] This is typically called automatically when the {@link Application} is destroyed.
     * > A typically user should not need to call this method directly.
     */
    public destroy(): void
    {
        this._deactivate();
        this._destroyTouchHook();

        // _deactivate keeps the main view's div and observer, so destroy every view fully here
        this._tracker.destroyAll();

        this._renderer = null;
        this._hookDiv = null;

        // Remove listeners using the stored bound references
        globalThis.removeEventListener('keydown', this._boundOnKeyDown);
        this._boundOnKeyDown = null;
        globalThis.document.removeEventListener('mousemove', this._boundOnMouseMove, true);
        this._boundOnMouseMove = null;
    }

    /**
     * Enables or disables the accessibility system.
     * @param enabled - Whether to enable or disable accessibility.
     * @example
     * ```js
     * app.renderer.accessibility.setAccessibilityEnabled(true); // Enable accessibility
     * app.renderer.accessibility.setAccessibilityEnabled(false); // Disable accessibility
     * ```
     */
    public setAccessibilityEnabled(enabled: boolean): void
    {
        if (enabled)
        {
            this._activate();
        }
        else
        {
            this._deactivate();
        }
    }

    private _getPool(accessibleType: string, view: AccessibilityViewData): AccessibleHTMLElement[]
    {
        view.pools[accessibleType] ??= [];

        return view.pools[accessibleType];
    }
}
