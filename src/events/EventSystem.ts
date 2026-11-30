import { ExtensionType } from '../extensions/Extensions';
import { type TrackedViewData, ViewTracker } from '../rendering/renderers/shared/view/ViewTracker';
import { EventBoundary } from './EventBoundary';
import { EventsTicker } from './EventTicker';
import { FederatedPointerEvent } from './FederatedPointerEvent';
import { FederatedWheelEvent } from './FederatedWheelEvent';

import type { ExtensionMetadata } from '../extensions/Extensions';
import type { PointData } from '../maths/point/PointData';
import type { System } from '../rendering/renderers/shared/system/System';
import type { CanvasView } from '../rendering/renderers/shared/view/CanvasView';
import type { Renderer } from '../rendering/renderers/types';
import type { TrackingData } from './EventBoundaryTypes';
import type { PixiTouch } from './FederatedEvent';
import type { EventMode } from './FederatedEventTarget';
import type { FederatedMouseEvent } from './FederatedMouseEvent';

const MOUSE_POINTER_ID = 1;
const TOUCH_TO_POINTER: Record<string, string> = {
    touchstart: 'pointerdown',
    touchend: 'pointerup',
    touchendoutside: 'pointerupoutside',
    touchmove: 'pointermove',
    touchcancel: 'pointercancel',
};

/**
 * Per-canvas event state tracked by the {@link EventSystem}
 *
 * The event system keeps one record for the renderer's main canvas and one for each canvas
 * registered with {@link AbstractRenderer#addView}. Each record has its own event boundary
 * (hit-testing and per-pointer state), coordinate mapping and cursor.
 * @category events
 * @internal
 */
export interface EventsViewData extends TrackedViewData
{
    /** The DOM element (usually a canvas) that the view's scoped event listeners are bound to. */
    element: HTMLElement;
    /** The event boundary that performs hit-testing and event dispatch for this view. */
    boundary: EventBoundary;
    /** The cursor mode currently applied to the element. */
    currentCursor: string | null;
    /**
     * A copy of an added view's client rect, measured on first use so pointer moves don't force a
     * layout per view per event. Cleared when the view renders, the page scrolls or resizes, a pointer
     * enters the canvas, or a gesture starts on it. Rendering catches a canvas that resized, or moved
     * without a scroll or resize event (CSS transform, sibling reflow). The main view ignores it and
     * measures its element on every mapping.
     */
    clientRect: { left: number; top: number; width: number; height: number } | null;
}

/**
 * Options for configuring the PixiJS event system. These options control how the event system
 * handles different types of interactions and event propagation.
 * @example
 * ```ts
 * // Basic event system configuration
 * const app = new Application();
 * await app.init({
 *     // Configure default interaction mode
 *     eventMode: 'static',
 *
 *     // Configure event features
 *     eventFeatures: {
 *         move: true,           // Enable pointer movement events
 *         globalMove: false,    // Disable global move events
 *         click: true,          // Enable click events
 *         wheel: true          // Enable wheel/scroll events
 *     }
 * });
 *
 * // Access event system after initialization
 * const eventSystem = app.renderer.events;
 * console.log(eventSystem.features); // Check enabled features
 * ```
 * @see {@link EventSystem} For the main event system implementation
 * @see {@link EventMode} For interaction mode details
 * @see {@link EventSystemFeatures} For all available feature options
 * @advanced
 * @category events
 */
export interface EventSystemOptions
{
    /**
     * The default event mode for all display objects.
     * Controls how objects respond to interaction events.
     *
     * Possible values:
     * - `'none'`: No interaction events
     * - `'passive'`: Only container's children receive events (default)
     * - `'auto'`: Receives events when parent is interactive
     * - `'static'`: Standard interaction events
     * - `'dynamic'`: Like static but with additional synthetic events
     * @default 'passive'
     */
    eventMode?: EventMode;

    /**
     * Configuration for enabling/disabling specific event features.
     * Use this to optimize performance by turning off unused functionality.
     * @example
     * ```ts
     * const app = new Application();
     * await app.init({
     *     eventFeatures: {
     *         // Core interaction events
     *         move: true,        // Pointer/mouse/touch movement
     *         click: true,       // Click/tap events
     *         wheel: true,       // Mouse wheel/scroll events
     *         // Global tracking
     *         globalMove: false  // Global pointer movement
     *     }
     * });
     * ```
     */
    eventFeatures?: Partial<EventSystemFeatures>;
}

/**
 * The event features that are enabled by the EventSystem. These features control
 * different types of interaction events in your PixiJS application.
 * @example
 * ```ts
 * // Configure features during application initialization
 * const app = new Application();
 * await app.init({
 *     eventFeatures: {
 *         // Basic interaction events
 *         move: true,        // Enable pointer movement tracking
 *         click: true,       // Enable click/tap events
 *         wheel: true,       // Enable mouse wheel/scroll events
 *         // Advanced features
 *         globalMove: false  // Disable global move tracking for performance
 *     }
 * });
 *
 * // Or configure after initialization
 * app.renderer.events.features.move = false;      // Disable movement events
 * app.renderer.events.features.globalMove = true; // Enable global tracking
 * ```
 * @since 7.2.0
 * @category events
 * @advanced
 */
export interface EventSystemFeatures
{
    /**
     * Enables pointer events associated with pointer movement.
     *
     * When enabled, these events will fire:
     * - `pointermove` / `mousemove` / `touchmove`
     * - `pointerout` / `mouseout`
     * - `pointerover` / `mouseover`
     * @example
     * ```ts
     * // Enable movement events
     * app.renderer.events.features.move = true;
     *
     * // Listen for movement
     * sprite.on('pointermove', (event) => {
     *     console.log('Pointer position:', event.global.x, event.global.y);
     * });
     * ```
     * @default true
     */
    move: boolean;

    /**
     * Enables global pointer move events that fire regardless of target.
     *
     * When enabled, these events will fire:
     * - `globalpointermove`
     * - `globalmousemove`
     * - `globaltouchmove`
     * @example
     * ```ts
     * // Enable global tracking
     * app.renderer.events.features.globalMove = true;
     *
     * // Track pointer globally
     * sprite.on('globalpointermove', (event) => {
     *     // Fires even when pointer is not over sprite
     *     console.log('Global position:', event.global.x, event.global.y);
     * });
     * ```
     * @default true
     */
    globalMove: boolean;
    /**
     * Enables pointer events associated with clicking/tapping.
     *
     * When enabled, these events will fire:
     * - `pointerdown` / `mousedown` / `touchstart` / `rightdown`
     * - `pointerup` / `mouseup` / `touchend` / `rightup`
     * - `pointerupoutside` / `mouseupoutside` / `touchendoutside` / `rightupoutside`
     * - `click` / `tap`
     * - `contextmenu`
     * @example
     * ```ts
     * // Enable click events
     * app.renderer.events.features.click = true;
     *
     * // Handle clicks
     * sprite.on('click', (event) => {
     *     console.log('Clicked at:', event.global.x, event.global.y);
     * });
     * ```
     * @default true
     */
    click: boolean;
    /**
     * Enables mouse wheel/scroll events.
     * @example
     * ```ts
     * // Enable wheel events
     * app.renderer.events.features.wheel = true;
     *
     * // Handle scrolling
     * sprite.on('wheel', (event) => {
     *     // Zoom based on scroll direction
     *     const scale = 1 + (event.deltaY / 1000);
     *     sprite.scale.set(sprite.scale.x * scale);
     * });
     * ```
     * @default true
     */
    wheel: boolean;
}

/**
 * The system for handling UI events in PixiJS applications. This class manages mouse, touch, and pointer events,
 * normalizing them into a consistent event model.
 * @example
 * ```ts
 * // Access event system through renderer
 * const eventSystem = app.renderer.events;
 *
 * // Configure event features
 * eventSystem.features.globalMove = false;  // Disable global move events
 * eventSystem.features.click = true;        // Enable click events
 *
 * // Set custom cursor styles
 * eventSystem.cursorStyles.default = 'pointer';
 * eventSystem.cursorStyles.grab = 'grab';
 *
 * // Get current pointer position
 * const pointer = eventSystem.pointer;
 * console.log(pointer.global.x, pointer.global.y);
 * ```
 *
 * Features:
 * - Normalizes browser events into consistent format
 * - Supports mouse, touch, and pointer events
 * - Handles event delegation and bubbling
 * - Provides cursor management
 * - Configurable event features
 * @see {@link EventBoundary} For event propagation and handling
 * @see {@link FederatedEvent} For the base event class
 * @see {@link EventMode} For interaction modes
 * @category events
 * @standard
 */
export class EventSystem implements System<EventSystemOptions>
{
    /** @ignore */
    public static extension: ExtensionMetadata = {
        name: 'events',
        type: [
            ExtensionType.WebGLSystem,
            ExtensionType.CanvasSystem,
            ExtensionType.WebGPUSystem,
        ],
        priority: -1,
    };

    /**
     * The event features that are enabled by the EventSystem
     * @since 7.2.0
     * @example
     * ```ts
     * import { EventSystem, EventSystemFeatures } from 'pixi.js';
     * // Access the default event features
     * EventSystem.defaultEventFeatures = {
     *     // Enable pointer movement events
     *     move: true,
     *     // Enable global pointer move events
     *     globalMove: true,
     *     // Enable click events
     *     click: true,
     *     // Enable wheel events
     *     wheel: true,
     * };
     * ```
     */
    public static defaultEventFeatures: EventSystemFeatures = {
        /** Enables pointer events associated with pointer movement. */
        move: true,
        /** Enables global pointer move events. */
        globalMove: true,
        /** Enables pointer events associated with clicking. */
        click: true,
        /** Enables wheel events. */
        wheel: true,
    };

    private static _defaultEventMode: EventMode;

    /**
     * The default interaction mode for all display objects.
     * @see Container.eventMode
     * @type {EventMode}
     * @readonly
     * @since 7.2.0
     */
    public static get defaultEventMode()
    {
        return this._defaultEventMode;
    }

    /**
     * The {@link EventBoundary} for the stage.
     *
     * The {@link EventBoundary#rootTarget rootTarget} of this root boundary is automatically set to
     * the last rendered object before any event processing is initiated. This means the main scene
     * needs to be rendered atleast once before UI events will start propagating.
     *
     * The root boundary should only be changed during initialization. Otherwise, any state held by the
     * event boundary may be lost (like hovered & pressed Containers).
     * @advanced
     */
    public readonly rootBoundary: EventBoundary;

    /**
     * Indicates whether the current device supports touch events according to the W3C Touch Events spec.
     * This is used to determine the appropriate event handling strategy.
     * @see {@link https://www.w3.org/TR/touch-events/} W3C Touch Events Specification
     * @readonly
     * @default 'ontouchstart' in globalThis
     */
    public readonly supportsTouchEvents = 'ontouchstart' in globalThis;

    /**
     * Indicates whether the current device supports pointer events according to the W3C Pointer Events spec.
     * Used to optimize event handling and provide more consistent cross-device interaction.
     * @see {@link https://www.w3.org/TR/pointerevents/} W3C Pointer Events Specification
     * @readonly
     * @default !!globalThis.PointerEvent
     */
    public readonly supportsPointerEvents = !!globalThis.PointerEvent;

    /**
     * Controls whether default browser actions are automatically prevented on pointer events.
     * When true, prevents default browser actions from occurring on pointer events.
     * @remarks
     * - Does not apply to pointer events for backwards compatibility
     * - preventDefault on pointer events stops mouse events from firing
     * - For every pointer event, there will always be either a mouse or touch event alongside it
     * - Setting this to false allows default browser actions (text selection, dragging images, etc.)
     * - Does not apply to `contextmenu`; call `event.preventDefault()` in a `contextmenu` listener instead
     * @example
     * ```ts
     * // Allow default browser actions
     * app.renderer.events.autoPreventDefault = false;
     *
     * // Block default actions (default)
     * app.renderer.events.autoPreventDefault = true;
     *
     * // Example with text selection
     * const text = new Text('Selectable text');
     * text.eventMode = 'static';
     * app.renderer.events.autoPreventDefault = false; // Allow text selection
     * ```
     * @default true
     */
    public autoPreventDefault: boolean;

    /**
     * Dictionary of custom cursor styles that can be used across the application.
     * Used to define how different cursor modes are handled when interacting with display objects.
     * @example
     * ```ts
     * // Access event system through renderer
     * const eventSystem = app.renderer.events;
     *
     * // Set string-based cursor styles
     * eventSystem.cursorStyles.default = 'pointer';
     * eventSystem.cursorStyles.hover = 'grab';
     * eventSystem.cursorStyles.drag = 'grabbing';
     *
     * // Use CSS object for complex styling
     * eventSystem.cursorStyles.custom = {
     *     cursor: 'url("custom.png") 2 2, auto',
     *     userSelect: 'none'
     * };
     *
     * // Use a url for custom cursors
     * const defaultIcon = 'url(\'https://pixijs.com/assets/bunny.png\'),auto';
     * eventSystem.cursorStyles.icon = defaultIcon;
     *
     * // Use callback function for dynamic cursors
     * eventSystem.cursorStyles.dynamic = (mode) => {
     *     // Update cursor based on mode
     *     document.body.style.cursor = mode === 'hover'
     *         ? 'pointer'
     *         : 'default';
     * };
     *
     * // Apply cursor style to a sprite
     * sprite.cursor = 'hover'; // Will use the hover style defined above
     * sprite.cursor = 'icon'; // Will apply the icon cursor
     * sprite.cursor = 'custom'; // Will apply the custom CSS styles
     * sprite.cursor = 'drag'; // Will apply the grabbing cursor
     * sprite.cursor = 'default'; // Will apply the default pointer cursor
     * sprite.cursor = 'dynamic'; // Will call the dynamic function
     * ```
     * @remarks
     * - Strings are treated as CSS cursor values
     * - Objects are applied as CSS styles to the DOM element
     * - Functions are called directly for custom cursor handling
     * - Default styles for 'default' and 'pointer' are provided
     * @default
     * ```ts
     * {
     *     default: 'inherit',
     *     pointer: 'pointer' // Default cursor styles
     * }
     * ```
     */
    public cursorStyles: Record<string, string | ((mode: string) => void) | CSSStyleDeclaration>;

    /**
     * The DOM element the main view's event listeners are bound to
     *
     * Defaults to the renderer's {@link AbstractRenderer#canvas canvas}. Assigning it calls
     * {@link EventSystem#setTargetElement}.
     */
    public get domElement(): HTMLElement
    {
        return this._views.mainView?.element ?? null;
    }

    public set domElement(element: HTMLElement)
    {
        this.setTargetElement(element);
    }

    /**
     * The resolution used to convert the main canvas's DOM client space into world space
     *
     * Canvases added with {@link AbstractRenderer#addView} use their own resolution.
     */
    public resolution = 1;

    /** The renderer managing this {@link EventSystem}. */
    public renderer: Renderer;

    /**
     * The event features that are enabled by the EventSystem
     * @since 7.2.0
     * @example
     * const app = new Application()
     * app.renderer.events.features.globalMove = false
     *
     * // to override all features use Object.assign
     * Object.assign(app.renderer.events.features, {
     *  move: false,
     *  globalMove: false,
     *  click: false,
     *  wheel: false,
     * })
     */
    public readonly features: EventSystemFeatures;

    private readonly _rootPointerEvent: FederatedPointerEvent;
    private readonly _rootWheelEvent: FederatedWheelEvent;
    /** Separate root event for `contextmenu`, so `pointer` and EventsTicker keep the last pointer state. */
    private readonly _rootContextMenuEvent: FederatedPointerEvent;
    /** Carrier event for secondary views, so {@link EventSystem#pointer} stays in the main view's space. */
    private readonly _viewPointerEvent: FederatedPointerEvent;

    /**
     * Per-canvas event state keyed by element. The constructor's create/destroy closures build and
     * tear down each view's boundary and listeners.
     */
    private readonly _views: ViewTracker<EventsViewData>;
    /**
     * The view each held pointer was pressed on, until its window-level up. An added view keeps
     * getting moves beyond its canvas only for these pointers; the boundary's own press entry can't
     * tell, as it outlives a release on the pressed object.
     */
    private readonly _pressedViews = new Map<number, EventsViewData>();
    /** Whether the shared document/window level listeners are currently attached. */
    private _globalEventsAdded: boolean;

    /**
     * @param {Renderer} renderer
     */
    constructor(renderer: Renderer)
    {
        this.renderer = renderer;
        this.rootBoundary = new EventBoundary(null);
        EventsTicker.init(this);

        this.autoPreventDefault = true;
        this._globalEventsAdded = false;

        this._rootPointerEvent = new FederatedPointerEvent(null);
        this._rootWheelEvent = new FederatedWheelEvent(null);
        this._rootContextMenuEvent = new FederatedPointerEvent(null);
        this._viewPointerEvent = new FederatedPointerEvent(null);

        this.cursorStyles = {
            default: 'inherit',
            pointer: 'pointer',
        };

        this.features = new Proxy({ ...EventSystem.defaultEventFeatures }, {
            set: (target, key, value) =>
            {
                target[key as keyof EventSystemFeatures] = value;

                // boundaries hold their own flag; added views that set globalMove themselves keep it
                if (key === 'globalMove')
                {
                    this.rootBoundary.enableGlobalMoveEvents = value;

                    const views = this._views.list;

                    for (let i = 0; i < views.length; i++)
                    {
                        const view = views[i];

                        view.boundary.enableGlobalMoveEvents = this._featureFor(view, 'globalMove');
                    }
                }

                return true;
            }
        });

        this._onPointerDown = this._onPointerDown.bind(this);
        this._onPointerMove = this._onPointerMove.bind(this);
        this._onPointerUp = this._onPointerUp.bind(this);
        this._onTouchMoveEnd = this._onTouchMoveEnd.bind(this);
        this._onPointerOverOut = this._onPointerOverOut.bind(this);
        this._onContextMenu = this._onContextMenu.bind(this);
        this._onClientRectInvalidate = this._onClientRectInvalidate.bind(this);
        this.onWheel = this.onWheel.bind(this);

        this._views = new ViewTracker<EventsViewData>({
            renderer,
            participates: (view) => view.events,
            // the main view keeps the rootBoundary (single-canvas behavior); added views get their own
            create: (view) => this._createView(
                view.canvas as unknown as HTMLElement,
                view.isMain ? this.rootBoundary : new EventBoundary(null),
                view.isMain,
                view,
            ),
            destroy: (data) => this._destroyView(data),
            onChange: () =>
            {
                // only added views cache a client rect, so a single-canvas app listens for neither
                this._toggleClientRectInvalidation(this._views.size > (this._views.mainView ? 1 : 0));

                if (this._views.size === 0)
                {
                    this._removeGlobalEvents();
                }
            },
        });
    }

    /**
     * Runner init called, view is available at this point.
     * @ignore
     */
    public init(options: EventSystemOptions): void
    {
        const { resolution } = this.renderer;

        this.resolution = resolution;
        EventSystem._defaultEventMode = options.eventMode ?? 'passive';
        Object.assign(this.features, options.eventFeatures ?? {});
        this.rootBoundary.enableGlobalMoveEvents = this.features.globalMove;

        // ViewSystem.init registers the main view through the viewAdded runner. The main view reads
        // this.features and the rootBoundary live, so the options above apply to it either way.
    }

    /**
     * Handle changing resolution.
     * @ignore
     */
    public resolutionChange(resolution: number): void
    {
        this.resolution = resolution;
    }

    /**
     * Runner hook called at the start of every render. Clears the cached client rect of the canvas
     * being rendered to.
     * @ignore
     */
    public prerender(): void
    {
        // ViewSystem resolved the active view in its own prerender, before the back buffer swaps the target
        const target = this.renderer.view.activeView;
        const view = target && this._views.get(target.canvas);

        // nothing fires when CSS moves a canvas, so re-measure once per frame
        if (view) view.clientRect = null;
    }

    /**
     * Runner hook called when a view is registered with the renderer. Binds the canvas's listeners
     * and creates its event boundary. Does nothing if the view opted out with {@link CanvasView#events}.
     * @param view - the view being registered
     * @ignore
     */
    public viewAdded(view: CanvasView): void
    {
        this._views.addFromView(view);
    }

    /**
     * Runner hook called when a view is removed from the renderer. Removes that canvas's listeners
     * and releases its boundary.
     * @param view - the view being removed
     * @ignore
     */
    public viewRemoved(view: CanvasView): void
    {
        this._views.removeView(view);
    }

    /** Destroys all event listeners and detaches the renderer. */
    public destroy(): void
    {
        EventsTicker.destroy();

        // destroyAll doesn't fire onChange, so remove the shared global listeners here
        this._views.destroyAll();
        this._removeGlobalEvents();
        this._toggleClientRectInvalidation(false);
        this.renderer = null;
    }

    /**
     * Sets the current cursor mode, handling any callbacks or CSS style changes.
     * The cursor can be a CSS cursor string, a custom callback function, or a key from the cursorStyles dictionary.
     * @param mode - Cursor mode to set. Can be:
     * - A CSS cursor string (e.g., 'pointer', 'grab')
     * - A key from the cursorStyles dictionary
     * - null/undefined to reset to default
     * @example
     * ```ts
     * // Using predefined cursor styles
     * app.renderer.events.setCursor('pointer');    // Set standard pointer cursor
     * app.renderer.events.setCursor('grab');       // Set grab cursor
     * app.renderer.events.setCursor(null);         // Reset to default
     *
     * // Using custom cursor styles
     * app.renderer.events.cursorStyles.custom = 'url("cursor.png"), auto';
     * app.renderer.events.setCursor('custom');     // Apply custom cursor
     *
     * // Using callback-based cursor
     * app.renderer.events.cursorStyles.dynamic = (mode) => {
     *     document.body.style.cursor = mode === 'hover' ? 'pointer' : 'default';
     * };
     * app.renderer.events.setCursor('dynamic');    // Trigger cursor callback
     * ```
     * @remarks
     * - Applies to the main canvas. Canvases added with {@link AbstractRenderer#addView} take their
     *   cursor from the object under the pointer on that canvas
     * - Has no effect on OffscreenCanvas except for callback-based cursors
     * - Caches current cursor to avoid unnecessary DOM updates
     * - Supports CSS cursor values, style objects, and callback functions
     * @see {@link EventSystem.cursorStyles} For defining custom cursor styles
     * @see {@link https://developer.mozilla.org/en-US/docs/Web/CSS/cursor} MDN Cursor Reference
     */
    public setCursor(mode: string): void
    {
        this._setCursor(mode, this._views.mainView);
    }

    /**
     * Sets the cursor mode on a view's element.
     * @param mode - the cursor mode to set
     * @param view - the view to apply the cursor to
     */
    private _setCursor(mode: string, view: EventsViewData): void
    {
        if (!view) return;

        mode ||= 'default';

        // if the mode didn't actually change, bail early
        if (view.currentCursor === mode)
        {
            return;
        }
        view.currentCursor = mode;

        const element = view.element;
        let applyStyles = true;

        // offscreen canvas does not support setting styles, but cursor modes can be functions,
        // in order to handle pixi rendered cursors, so we can't bail
        if (globalThis.OffscreenCanvas && element instanceof OffscreenCanvas)
        {
            applyStyles = false;
        }
        const style = this.cursorStyles[mode];

        // only do things if there is a cursor style for it
        if (style)
        {
            switch (typeof style)
            {
                case 'string':
                    // string styles are handled as cursor CSS
                    if (applyStyles)
                    {
                        element.style.cursor = style;
                    }
                    break;
                case 'function':
                    // functions are just called, and passed the cursor mode
                    style(mode);
                    break;
                case 'object':
                    // if it is an object, assume that it is a dictionary of CSS styles,
                    // apply it to the interactionDOMElement
                    if (applyStyles)
                    {
                        Object.assign(element.style, style);
                    }
                    break;
            }
        }
        else if (applyStyles && typeof mode === 'string' && !Object.prototype.hasOwnProperty.call(this.cursorStyles, mode))
        {
            // if it mode is a string (not a Symbol) and cursorStyles doesn't have any entry
            // for the mode, then assume that the dev wants it to be CSS for the cursor.
            element.style.cursor = mode;
        }
    }

    /**
     * The global pointer event instance containing the most recent pointer state.
     * This is useful for accessing pointer information without listening to events.
     *
     * Its coordinates are always in the main canvas's space, even while the pointer is over a
     * canvas added with {@link AbstractRenderer#addView}.
     * @example
     * ```ts
     * // Access current pointer position at any time
     * const eventSystem = app.renderer.events;
     * const pointer = eventSystem.pointer;
     *
     * // Get global coordinates
     * console.log('Position:', pointer.global.x, pointer.global.y);
     *
     * // Check button state
     * console.log('Buttons pressed:', pointer.buttons);
     *
     * // Get pointer type and pressure
     * console.log('Type:', pointer.pointerType);
     * console.log('Pressure:', pointer.pressure);
     * ```
     * @readonly
     * @since 7.2.0
     * @see {@link FederatedPointerEvent} For all available pointer properties
     */
    public get pointer(): Readonly<FederatedPointerEvent>
    {
        return this._rootPointerEvent;
    }

    /**
     * Returns the {@link EventBoundary} that handles events for a canvas, with its `rootTarget` set to
     * the scene last rendered to that canvas
     *
     * An element that isn't a registered canvas resolves to the main view. Accessibility uses it to
     * dispatch an accessible div's events to the canvas the div belongs to.
     * @param element - The canvas whose view to resolve; defaults to the main view.
     * @returns The boundary for that canvas.
     * @internal
     */
    public boundaryForElement(element?: EventTarget | null): EventBoundary
    {
        const view = (element && this._views.get(element)) || this._views.mainView;

        if (!view) return this.rootBoundary;

        view.boundary.rootTarget = this._views.rootFor(view);

        return view.boundary;
    }

    /**
     * Resolves the view a DOM event was scoped to. Canvas-scoped listeners route by the
     * element they fired on; direct calls (no `currentTarget`) fall back to the main view.
     * @param nativeEvent - The native event to resolve a view for.
     */
    private _getViewForEvent(nativeEvent: Event): EventsViewData | null
    {
        return (nativeEvent.currentTarget && this._views.get(nativeEvent.currentTarget)) || this._views.mainView;
    }

    /**
     * Reads an event feature for a view. The main view uses {@link EventSystem#features}; an added view
     * uses its own {@link CanvasView#eventFeatures} where it set the key. The main CanvasView's
     * `eventFeatures` hold the init options, which are already in {@link EventSystem#features}.
     * @param view - The view to read the feature for.
     * @param key - The feature to read.
     */
    private _featureFor(view: EventsViewData, key: keyof EventSystemFeatures): boolean
    {
        const own = view === this._views.mainView ? undefined : view.canvasView.eventFeatures?.[key];

        return own ?? this.features[key];
    }

    /**
     * Maps, dispatches, and applies the cursor for a set of normalized pointer events
     * against a single view.
     * @param view - The view to dispatch into.
     * @param normalizedEvents - The normalized pointer events from one native event.
     * @param type - Replaces each event's type, e.g. `pointerupoutside` for a release beyond the view.
     * @param carrier - The event to bootstrap into. Only the main view writes the public
     * {@link EventSystem#pointer} state.
     */
    private _dispatchToView(
        view: EventsViewData,
        normalizedEvents: PointerEvent[],
        type?: string,
        carrier = view === this._views.mainView ? this._rootPointerEvent : this._viewPointerEvent,
    ): void
    {
        const rootTarget = this._views.rootFor(view);

        if (!rootTarget) return;

        view.boundary.rootTarget = rootTarget;

        for (let i = 0, j = normalizedEvents.length; i < j; i++)
        {
            const event = this._bootstrapEvent(carrier, normalizedEvents[i], view);

            if (type) event.type = type;

            view.boundary.mapEvent(event);
        }

        this._setCursor(view.boundary.cursor, view);
    }

    /**
     * Event handler for pointer down events on a view's element.
     * @param nativeEvent - The native mouse/pointer/touch event.
     */
    private _onPointerDown(nativeEvent: MouseEvent | PointerEvent | TouchEvent): void
    {
        const view = this._getViewForEvent(nativeEvent);

        if (!this._featureFor(view, 'click')) return;

        // re-measure at the start of a gesture (see EventsViewData#clientRect)
        view.clientRect = null;

        const events = this._normalizeToPointerData(nativeEvent);

        for (let i = 0, j = events.length; i < j; i++)
        {
            this._pressedViews.set(events[i].pointerId, view);
        }

        /*
         * No need to prevent default on natural pointer events, as there are no side effects
         * Normalized events, however, may have the double mousedown/touchstart issue on the native android browser,
         * so still need to be prevented.
         */

        // Guaranteed that there will be at least one event in events, and all events must have the same pointer type

        if (this.autoPreventDefault && (events[0] as any).isNormalized)
        {
            const cancelable = nativeEvent.cancelable || !('cancelable' in nativeEvent);

            if (cancelable)
            {
                nativeEvent.preventDefault();
            }
        }

        this._dispatchToView(view, events);
    }

    /**
     * Reads a pointer's tracking data from a boundary without creating an entry. The boundary's
     * own `trackingData()` allocates for any unknown id, which would add an entry to every boundary
     * on every native event.
     * @param boundary - the view boundary to read tracking state from
     * @param pointerId - the pointer to look up
     */
    private _peekTrackingData(boundary: EventBoundary, pointerId: number): TrackingData | undefined
    {
        // eslint-disable-next-line dot-notation
        return boundary['mappingState'].trackingData[pointerId];
    }

    /**
     * Whether a boundary still holds a press entry for the given pointer
     *
     * The boundary drops the entry only on an up outside the pressed object, so it also outlives a
     * click. A view holding one gets the next window-level up, even outside its canvas.
     * @param boundary - the view boundary to inspect
     * @param pointerId - the pointer to check for a tracked press
     */
    private _hasActivePress(boundary: EventBoundary, pointerId: number): boolean
    {
        const data = this._peekTrackingData(boundary, pointerId);

        if (!data) return false;

        const press = data.pressTargetsByButton;

        for (const button in press)
        {
            if (press[button]) return true;
        }

        return false;
    }

    /**
     * Forgets the pressed view of each pointer in one native up
     * @param normalizedEvents - the normalized pointer events from one native up
     */
    private _releasePresses(normalizedEvents: PointerEvent[]): void
    {
        for (let i = 0, j = normalizedEvents.length; i < j; i++)
        {
            this._pressedViews.delete(normalizedEvents[i].pointerId);
        }
    }

    /**
     * How a document-level move reaches a canvas added with {@link AbstractRenderer#addView}. It's a
     * move while the pointer is over the canvas or a press that began on it is held. Once the pointer
     * is outside with no press, hover left on the view is cleared with a `pointerout` instead, so the
     * view never hovers objects that lie beyond its canvas. A canvas outside the document gets nothing.
     * @param view - the added view
     * @param normalizedEvents - the normalized pointer events from one native move
     * @returns the type to dispatch the move as, or `null` to skip the view
     */
    private _addedViewMoveType(view: EventsViewData, normalizedEvents: PointerEvent[]): 'pointermove' | 'pointerout' | null
    {
        if (!view.element.isConnected) return null;

        // measure a missing rect here (dispatch would anyway) so views the pointer is outside skip the hit-test
        if (!view.clientRect) this._measureClientRect(view);

        let hovering = false;

        for (let i = 0, j = normalizedEvents.length; i < j; i++)
        {
            const pointerEvent = normalizedEvents[i];
            const pointerId = pointerEvent.pointerId;

            if (this._pointerInsideRect(view, pointerEvent) || this._pressedViews.get(pointerId) === view)
            {
                return 'pointermove';
            }

            hovering ||= this._peekTrackingData(view.boundary, pointerId)?.overTargets?.length > 0;
        }

        return hovering ? 'pointerout' : null;
    }

    /**
     * Whether a pointer's client position lies inside a view's cached client rect
     * @param view - the view whose cached rect to test against
     * @param nativeEvent - the pointer event whose client position to test
     */
    private _pointerInsideRect(view: EventsViewData, nativeEvent: PointerEvent): boolean
    {
        const rect = view.clientRect;
        const { clientX, clientY } = nativeEvent;

        return clientX >= rect.left
            && clientX <= rect.left + rect.width
            && clientY >= rect.top
            && clientY <= rect.top + rect.height;
    }

    /**
     * Event handler for pointer move events, listened to at the document level so drags keep
     * receiving moves outside their canvas. The main view gets every move, as a single canvas does;
     * an added view gets one only when it needs it (see `_addedViewMoveType`).
     * @param nativeEvent - The native mouse/pointer/touch events.
     */
    private _onPointerMove(nativeEvent: MouseEvent | PointerEvent | TouchEvent): void
    {
        EventsTicker.pointerMoved();

        const normalizedEvents = this._normalizeToPointerData(nativeEvent);
        const views = this._views.list;

        for (let i = 0, j = views.length; i < j; i++)
        {
            const view = views[i];

            if (!this._featureFor(view, 'move')) continue;

            if (view === this._views.mainView)
            {
                this._dispatchToView(view, normalizedEvents);

                continue;
            }

            const type = this._addedViewMoveType(view, normalizedEvents);

            if (type) this._dispatchToView(view, normalizedEvents, type);
        }
    }

    /**
     * Whether the window-level up must be delivered to a view. The main view always gets it, since
     * it writes the public {@link EventSystem#pointer} state. A secondary view gets it when the
     * release lands on its canvas, or when it holds a press for the pointer that needs its
     * `pointerupoutside`.
     * @param view - the view to test
     * @param isInside - whether the up's native target is this view's element
     * @param normalizedEvents - the normalized pointer events from one native up
     */
    private _viewNeedsUp(view: EventsViewData, isInside: boolean, normalizedEvents: PointerEvent[]): boolean
    {
        if (isInside || view === this._views.mainView) return true;

        for (let i = 0, j = normalizedEvents.length; i < j; i++)
        {
            if (this._hasActivePress(view.boundary, normalizedEvents[i].pointerId)) return true;
        }

        return false;
    }

    /**
     * Event handler for pointer up events, listened to at the window level so releases outside a
     * canvas fire `pointerupoutside`. Each view that needs the up (see `_viewNeedsUp`) decides
     * whether it landed inside or outside its own canvas.
     * @param nativeEvent - The native mouse/pointer/touch event.
     */
    private _onPointerUp(nativeEvent: MouseEvent | PointerEvent | TouchEvent): void
    {
        const target = this._eventTarget(nativeEvent);
        const normalizedEvents = this._normalizeToPointerData(nativeEvent);
        const views = this._views.list;

        for (let i = 0, j = views.length; i < j; i++)
        {
            const view = views[i];

            if (!this._featureFor(view, 'click')) continue;

            const isInside = target === view.element;

            if (!this._viewNeedsUp(view, isInside, normalizedEvents)) continue;

            this._dispatchToView(view, normalizedEvents, isInside ? undefined : 'pointerupoutside');
        }

        this._releasePresses(normalizedEvents);
    }

    /**
     * Event handler for legacy `touchmove` and `touchend`, bound to each view's element when pointer
     * events are unsupported. A touch event always targets the element that received its `touchstart`,
     * so it belongs to that element's view alone.
     * @param nativeEvent - The native touch event.
     */
    private _onTouchMoveEnd(nativeEvent: TouchEvent): void
    {
        const view = this._views.get(nativeEvent.currentTarget);
        const isMove = nativeEvent.type === 'touchmove';
        const normalizedEvents = this._normalizeToPointerData(nativeEvent);

        if (!isMove) this._releasePresses(normalizedEvents);

        if (!this._featureFor(view, isMove ? 'move' : 'click')) return;

        if (isMove) EventsTicker.pointerMoved();

        const outside = !isMove && this._eventTarget(nativeEvent) !== view.element;

        this._dispatchToView(view, normalizedEvents, outside ? 'pointerupoutside' : undefined);
    }

    /**
     * The element a native event was dispatched to, read through `composedPath` so an element inside
     * a shadow root is found.
     * @param nativeEvent - The native event.
     */
    private _eventTarget(nativeEvent: Event): EventTarget
    {
        const path = nativeEvent.composedPath?.();

        return path?.length > 0 ? path[0] : nativeEvent.target;
    }

    /**
     * Event handler for pointer over & out events on a view's element.
     * @param nativeEvent - The native mouse/pointer/touch event.
     */
    private _onPointerOverOut(nativeEvent: MouseEvent | PointerEvent | TouchEvent): void
    {
        const view = this._getViewForEvent(nativeEvent);

        // re-measure on enter (see EventsViewData#clientRect), before the click gate so a
        // click-disabled view still refreshes; leaving keeps the cache
        if (nativeEvent.type === 'pointerover' || nativeEvent.type === 'mouseover')
        {
            view.clientRect = null;
        }

        if (!this._featureFor(view, 'click')) return;

        this._dispatchToView(view, this._normalizeToPointerData(nativeEvent));
    }

    /**
     * Event handler for `contextmenu` events on a view's element.
     *
     * {@link EventSystem#autoPreventDefault autoPreventDefault} does not apply, so the browser menu
     * opens unless a listener calls `preventDefault()`.
     * @param nativeEvent - The native mouse/pointer event.
     */
    private _onContextMenu(nativeEvent: MouseEvent | PointerEvent): void
    {
        const view = this._getViewForEvent(nativeEvent);

        if (!this._featureFor(view, 'click')) return;

        this._dispatchToView(view, this._normalizeToPointerData(nativeEvent), undefined, this._rootContextMenuEvent);
    }

    /**
     * Passive handler for `wheel` events on a view's element.
     * @param nativeEvent - The native wheel event.
     */
    protected onWheel(nativeEvent: WheelEvent): void
    {
        const view = this._getViewForEvent(nativeEvent);

        if (!this._featureFor(view, 'wheel')) return;

        // the main view goes through the protected method so a subclass that overrides it keeps control
        const wheelEvent = view === this._views.mainView
            ? this.normalizeWheelEvent(nativeEvent)
            : this._normalizeWheelEvent(nativeEvent, view);

        view.boundary.rootTarget = this._views.rootFor(view);
        view.boundary.mapEvent(wheelEvent);
    }

    /**
     * Sets the {@link EventSystem#domElement domElement} and binds event listeners.
     * This method manages the DOM event bindings for the event system, allowing you to
     * change or remove the target element that receives input events.
     * > [!IMPORTANT] This will default to the canvas element of the renderer, so you
     * > should not need to call this unless you are using a custom element.
     *
     * Only the main canvas is rebound. Canvases added with {@link AbstractRenderer#addView} keep
     * their own listeners.
     * @param element - The new DOM element to bind events to, or null to remove the main canvas's bindings
     * @example
     * ```ts
     * // Set a new canvas element as the target
     * const canvas = document.createElement('canvas');
     * app.renderer.events.setTargetElement(canvas);
     *
     * // Remove the main canvas's event bindings
     * app.renderer.events.setTargetElement(null);
     *
     * // Switch to a different canvas
     * const newCanvas = document.querySelector('#game-canvas');
     * app.renderer.events.setTargetElement(newCanvas);
     * ```
     * @remarks
     * - Automatically removes event listeners from previous element
     * - Required for the event system to function
     * - Safe to call multiple times
     * @see {@link EventSystem#domElement} The current DOM element
     * @see {@link EventsTicker} For the ticker system that tracks pointer movement
     */
    public setTargetElement(element: HTMLElement): void
    {
        const mainView = this._views.mainView;

        if (mainView)
        {
            this._views.removeByKey(mainView.element);
        }

        // the ticker is keyed to the main element, so its lifecycle is owned here
        // rather than by the shared global listeners
        EventsTicker.removeTickerListener();
        EventsTicker.domElement = element;

        if (element)
        {
            // a canvas already registered as a secondary view is replaced, since the main view owns the rootBoundary
            if (this._views.get(element))
            {
                this._views.removeByKey(element);
            }

            // a custom element has no CanvasView, so build its data here; register() skips the create closure
            const data = this._createView(element, this.rootBoundary, true, null);

            this._views.register(element, true, data);
        }
    }

    /**
     * Builds a view record for the given element and attaches its event listeners. Used as the
     * tracker's `create` closure and by {@link EventSystem#setTargetElement} for a custom main element.
     * The tracker stores the record and fires `onChange`.
     * @param element - the DOM element the view is bound to
     * @param boundary - the event boundary that owns hit-testing for the view
     * @param isMain - whether this is the main view; it owns the ticker and the public pointer state
     * @param canvasView - the canvas view this record is for, or null for a custom main element
     */
    private _createView(
        element: HTMLElement,
        boundary: EventBoundary,
        isMain: boolean,
        canvasView: CanvasView | null,
    ): EventsViewData
    {
        const view: EventsViewData = {
            element,
            boundary,
            currentCursor: null,
            canvasView,
            clientRect: null,
        };

        // the rootBoundary already follows this.features through init and the features setter
        if (!isMain) boundary.enableGlobalMoveEvents = this._featureFor(view, 'globalMove');

        this._addGlobalEvents();
        this._toggleViewEvents(view, true);

        if (isMain)
        {
            // the ticker is keyed to the main element, so its lifecycle is owned here
            EventsTicker.removeTickerListener();
            EventsTicker.domElement = element;
            EventsTicker.addTickerListener();
        }

        return view;
    }

    /**
     * Removes a view's element listeners and releases its references. Used as the tracker's
     * `destroy` closure. The shared global listeners are removed separately once the last view is gone.
     * @param view - the view to tear down
     */
    private _destroyView(view: EventsViewData): void
    {
        this._toggleViewEvents(view, false);

        // the rootBoundary outlives the main view, so it mustn't keep the old scene alive
        view.boundary.rootTarget = null;
    }

    /** Register the shared document/window level listeners (move + up). */
    private _addGlobalEvents(): void
    {
        if (this._globalEventsAdded)
        {
            return;
        }

        this._toggleGlobalEvents(true);
        this._globalEventsAdded = true;
    }

    /** Unregister the shared document/window level listeners. */
    private _removeGlobalEvents(): void
    {
        if (!this._globalEventsAdded)
        {
            return;
        }

        this._toggleGlobalEvents(false);
        this._globalEventsAdded = false;
    }

    /**
     * Adds or removes the shared document/window level listeners. Moves are listened to
     * document-wide so drags continue outside a canvas; ups are window-wide so
     * `pointerupoutside` can be synthesized.
     * @param add - whether to add or remove the listeners
     */
    private _toggleGlobalEvents(add: boolean): void
    {
        const method = add ? 'addEventListener' : 'removeEventListener';
        const onPointerMove = this._onPointerMove as EventListener;
        const onPointerUp = this._onPointerUp as EventListener;

        if (this.supportsPointerEvents)
        {
            globalThis.document[method]('pointermove', onPointerMove, true);
            globalThis[method]('pointerup', onPointerUp, true);
        }
        else
        {
            globalThis.document[method]('mousemove', onPointerMove, true);
            globalThis[method]('mouseup', onPointerUp, true);
        }
    }

    /**
     * Adds or removes the page scroll and resize listeners that clear cached client rects. Adding or
     * removing twice is harmless, as the DOM ignores a duplicate listener.
     * @param add - whether to add or remove the listeners
     */
    private _toggleClientRectInvalidation(add: boolean): void
    {
        const method = add ? 'addEventListener' : 'removeEventListener';
        const onInvalidate = this._onClientRectInvalidate as EventListener;

        globalThis[method]('scroll', onInvalidate, true);
        globalThis[method]('resize', onInvalidate);
    }

    /**
     * Invalidates every view's cached client rect. Bound to page scroll and resize, both of which
     * move a canvas's position on screen without the canvas itself resizing.
     */
    private _onClientRectInvalidate(): void
    {
        const views = this._views.list;

        for (let i = 0, j = views.length; i < j; i++)
        {
            views[i].clientRect = null;
        }
    }

    /**
     * Adds or removes the element-scoped listeners on a view's element.
     * @param view - the view whose element to bind
     * @param add - whether to add or remove the listeners
     */
    private _toggleViewEvents(view: EventsViewData, add: boolean): void
    {
        const element = view.element;
        const method = add ? 'addEventListener' : 'removeEventListener';
        const style = element.style as CrossCSSStyleDeclaration;
        const onPointerDown = this._onPointerDown as EventListener;
        const onTouchMoveEnd = this._onTouchMoveEnd as EventListener;
        const onPointerOverOut = this._onPointerOverOut as EventListener;

        // offscreen canvas does not have style, so check first
        if (style)
        {
            if ((globalThis.navigator as any).msPointerEnabled)
            {
                style.msContentZooming = add ? 'none' : '';
                style.msTouchAction = add ? 'none' : '';
            }
            else if (this.supportsPointerEvents)
            {
                style.touchAction = add ? 'none' : '';
            }
        }

        if (this.supportsPointerEvents)
        {
            element[method]('pointerdown', onPointerDown, true);
            // pointerout is fired in addition to pointerup (for touch events) and pointercancel
            // we already handle those, so for the purposes of what we do in onPointerOut, we only
            // care about the pointerleave event
            element[method]('pointerleave', onPointerOverOut, true);
            element[method]('pointerover', onPointerOverOut, true);
        }
        else
        {
            element[method]('mousedown', onPointerDown, true);
            element[method]('mouseout', onPointerOverOut, true);
            element[method]('mouseover', onPointerOverOut, true);

            if (this.supportsTouchEvents)
            {
                element[method]('touchstart', onPointerDown, true);
                element[method]('touchend', onTouchMoveEnd, true);
                element[method]('touchmove', onTouchMoveEnd, true);
            }
        }

        element[method]('wheel', this.onWheel as EventListener, add ? { passive: true, capture: true } : true);
        element[method]('contextmenu', this._onContextMenu as EventListener, true);
    }

    /**
     * Maps coordinates from DOM/screen space into PixiJS normalized coordinates.
     * This takes into account the current scale, position, and resolution of the DOM element.
     * @param point - The point to store the mapped coordinates in
     * @param x - The x coordinate in DOM/client space
     * @param y - The y coordinate in DOM/client space
     * @example
     * ```ts
     * // Map mouse coordinates to PixiJS space
     * const point = new Point();
     * app.renderer.events.mapPositionToPoint(
     *     point,
     *     event.clientX,
     *     event.clientY
     * );
     * console.log('Mapped position:', point.x, point.y);
     *
     * // Using with pointer events
     * sprite.on('pointermove', (event) => {
     *     // event.global already contains mapped coordinates
     *     console.log('Global:', event.global.x, event.global.y);
     *
     *     // Map to local coordinates
     *     const local = event.getLocalPosition(sprite);
     *     console.log('Local:', local.x, local.y);
     * });
     * ```
     * @remarks
     * - Accounts for element scaling and positioning
     * - Adjusts for device pixel ratio/resolution
     * - Maps against the main canvas, not canvases added with {@link AbstractRenderer#addView}
     * - Pointer and wheel events on the main canvas map through this method, so replacing it changes their positions
     */
    public mapPositionToPoint(point: PointData, x: number, y: number): void
    {
        this._mapPositionToPoint(point, x, y, this._views.mainView);
    }

    /**
     * Measures a connected added view's client rect and caches it on the view
     * (see {@link EventsViewData#clientRect}).
     * @param view - The view whose element to measure and cache
     * @returns The freshly cached rect
     */
    private _measureClientRect(view: EventsViewData): EventsViewData['clientRect']
    {
        const { left, top, width, height } = view.element.getBoundingClientRect();

        view.clientRect = { left, top, width, height };

        return view.clientRect;
    }

    /**
     * Maps coordinates from DOM/client space into a view's PixiJS coordinate space, using
     * that view's element rect and resolution.
     * @param point - The point to store the mapped coordinates in
     * @param x - The x coordinate in DOM/client space
     * @param y - The y coordinate in DOM/client space
     * @param view - The view to map against
     */
    private _mapPositionToPoint(point: PointData, x: number, y: number, view: EventsViewData): void
    {
        const element = view.element as HTMLCanvasElement;
        const isMain = view === this._views.mainView;
        let rect: EventsViewData['clientRect'];

        // a disconnected element has no layout box. The main view measures on every mapping, as
        // single-canvas apps always have: a cached rect would go stale when CSS moves the canvas.
        if (!element.isConnected)
        {
            rect = { left: 0, top: 0, width: element.width, height: element.height };
        }
        else if (isMain)
        {
            rect = element.getBoundingClientRect();
        }
        else
        {
            rect = view.clientRect ?? this._measureClientRect(view);
        }

        // a custom main element has no canvas view, so the main view follows the renderer resolution
        const resolutionMultiplier = 1.0 / (isMain ? this.resolution : view.canvasView.resolution);

        point.x = ((x - rect.left) * (element.width / rect.width)) * resolutionMultiplier;
        point.y = ((y - rect.top) * (element.height / rect.height)) * resolutionMultiplier;
    }

    /**
     * Maps a native event's client position into a view's space. The main view maps through the
     * public {@link EventSystem#mapPositionToPoint}, so an app that replaces it keeps control.
     * @param point - The point to store the mapped coordinates in
     * @param nativeEvent - The native event whose client position to map
     * @param view - The view to map against
     */
    private _mapEventToView(point: PointData, nativeEvent: MouseEvent, view: EventsViewData): void
    {
        if (view === this._views.mainView) this.mapPositionToPoint(point, nativeEvent.clientX, nativeEvent.clientY);
        else this._mapPositionToPoint(point, nativeEvent.clientX, nativeEvent.clientY, view);
    }

    /**
     * Ensures that the original event object contains all data that a regular pointer event would have
     * @param event - The original event data from a touch or mouse event
     * @returns An array containing a single normalized pointer event, in the case of a pointer
     *  or mouse event, or a multiple normalized pointer events if there are multiple changed touches
     */
    private _normalizeToPointerData(event: TouchEvent | MouseEvent | PointerEvent): PointerEvent[]
    {
        const normalizedEvents = [];

        if (this.supportsTouchEvents && event instanceof TouchEvent)
        {
            for (let i = 0, li = event.changedTouches.length; i < li; i++)
            {
                const touch = event.changedTouches[i] as PixiTouch;

                if (typeof touch.button === 'undefined') touch.button = 0;
                if (typeof touch.buttons === 'undefined') touch.buttons = 1;
                if (typeof touch.isPrimary === 'undefined')
                {
                    touch.isPrimary = event.touches.length === 1 && event.type === 'touchstart';
                }
                if (typeof touch.width === 'undefined') touch.width = touch.radiusX || 1;
                if (typeof touch.height === 'undefined') touch.height = touch.radiusY || 1;
                if (typeof touch.tiltX === 'undefined') touch.tiltX = 0;
                if (typeof touch.tiltY === 'undefined') touch.tiltY = 0;
                if (typeof touch.pointerType === 'undefined') touch.pointerType = 'touch';
                if (typeof touch.pointerId === 'undefined') touch.pointerId = touch.identifier || 0;
                if (typeof touch.pressure === 'undefined') touch.pressure = touch.force || 0.5;
                if (typeof touch.twist === 'undefined') touch.twist = 0;
                if (typeof touch.tangentialPressure === 'undefined') touch.tangentialPressure = 0;
                // TODO: Remove these, as layerX/Y is not a standard, is deprecated, has uneven
                // support, and the fill ins are not quite the same
                // offsetX/Y might be okay, but is not the same as clientX/Y when the canvas's top
                // left is not 0,0 on the page
                if (typeof touch.layerX === 'undefined') touch.layerX = touch.offsetX = touch.clientX;
                if (typeof touch.layerY === 'undefined') touch.layerY = touch.offsetY = touch.clientY;

                // mark the touch as normalized, just so that we know we did it
                touch.isNormalized = true;
                touch.type = event.type;

                // Copy modifier keys from the TouchEvent to the touch object
                // These properties exist on TouchEvent, not on individual Touch objects
                touch.altKey ??= event.altKey;
                touch.ctrlKey ??= event.ctrlKey;
                touch.metaKey ??= event.metaKey;
                touch.shiftKey ??= event.shiftKey;

                normalizedEvents.push(touch);
            }
        }
        // apparently PointerEvent subclasses MouseEvent, so yay
        else if (!globalThis.MouseEvent
            || (event instanceof MouseEvent && (!this.supportsPointerEvents || !(event instanceof globalThis.PointerEvent))))
        {
            const tempEvent = event as PixiPointerEvent;

            if (typeof tempEvent.isPrimary === 'undefined') tempEvent.isPrimary = true;
            if (typeof tempEvent.width === 'undefined') tempEvent.width = 1;
            if (typeof tempEvent.height === 'undefined') tempEvent.height = 1;
            if (typeof tempEvent.tiltX === 'undefined') tempEvent.tiltX = 0;
            if (typeof tempEvent.tiltY === 'undefined') tempEvent.tiltY = 0;
            if (typeof tempEvent.pointerType === 'undefined') tempEvent.pointerType = 'mouse';
            if (typeof tempEvent.pointerId === 'undefined') tempEvent.pointerId = MOUSE_POINTER_ID;
            if (typeof tempEvent.pressure === 'undefined') tempEvent.pressure = 0.5;
            if (typeof tempEvent.twist === 'undefined') tempEvent.twist = 0;
            if (typeof tempEvent.tangentialPressure === 'undefined') tempEvent.tangentialPressure = 0;

            // mark the mouse event as normalized, just so that we know we did it
            tempEvent.isNormalized = true;

            normalizedEvents.push(tempEvent);
        }
        else
        {
            normalizedEvents.push(event);
        }

        return normalizedEvents as PointerEvent[];
    }

    /**
     * Normalizes the native {@link https://w3c.github.io/uievents/#interface-wheelevent WheelEvent}.
     *
     * The returned {@link FederatedWheelEvent} is a shared instance. It will not persist across
     * multiple native wheel events.
     * @param nativeEvent - The native wheel event that occurred on the canvas.
     * @returns A federated wheel event.
     */
    protected normalizeWheelEvent(nativeEvent: WheelEvent): FederatedWheelEvent
    {
        return this._normalizeWheelEvent(nativeEvent, this._views.mainView);
    }

    /**
     * Normalizes a native wheel event against a view's canvas
     *
     * See {@link EventSystem#normalizeWheelEvent}.
     * @param nativeEvent - The native wheel event that occurred on the canvas.
     * @param view - The view the event was scoped to.
     * @returns A federated wheel event.
     */
    private _normalizeWheelEvent(nativeEvent: WheelEvent, view: EventsViewData): FederatedWheelEvent
    {
        const event = this._rootWheelEvent;

        this._transferMouseData(event, nativeEvent);

        // When WheelEvent is triggered by scrolling with mouse wheel, reading WheelEvent.deltaMode
        // before deltaX/deltaY/deltaZ on Firefox will result in WheelEvent.DOM_DELTA_LINE (1),
        // while reading WheelEvent.deltaMode after deltaX/deltaY/deltaZ on Firefox or reading
        // in any order on other browsers will result in WheelEvent.DOM_DELTA_PIXEL (0).
        // Therefore, we need to read WheelEvent.deltaMode after deltaX/deltaY/deltaZ in order to
        // make its behavior more consistent across browsers.
        // @see https://github.com/pixijs/pixijs/issues/8970
        event.deltaX = nativeEvent.deltaX;
        event.deltaY = nativeEvent.deltaY;
        event.deltaZ = nativeEvent.deltaZ;
        event.deltaMode = nativeEvent.deltaMode;

        this._mapEventToView(event.screen, nativeEvent, view);
        event.global.copyFrom(event.screen);
        event.offset.copyFrom(event.screen);

        event.nativeEvent = nativeEvent;
        event.type = nativeEvent.type;

        return event;
    }

    /**
     * Normalizes the `nativeEvent` into a federateed {@link FederatedPointerEvent}.
     * @param event
     * @param nativeEvent
     * @param view - The view the event was scoped to.
     */
    private _bootstrapEvent(
        event: FederatedPointerEvent,
        nativeEvent: PointerEvent,
        view: EventsViewData
    ): FederatedPointerEvent
    {
        event.originalEvent = null;
        event.nativeEvent = nativeEvent;

        event.pointerId = nativeEvent.pointerId;
        event.width = nativeEvent.width;
        event.height = nativeEvent.height;
        event.isPrimary = nativeEvent.isPrimary;
        event.pointerType = nativeEvent.pointerType;
        event.pressure = nativeEvent.pressure;
        event.tangentialPressure = nativeEvent.tangentialPressure;
        event.tiltX = nativeEvent.tiltX;
        event.tiltY = nativeEvent.tiltY;
        event.twist = nativeEvent.twist;
        this._transferMouseData(event, nativeEvent);

        this._mapEventToView(event.screen, nativeEvent, view);
        event.global.copyFrom(event.screen);// global = screen for top-level
        event.offset.copyFrom(event.screen);// EventBoundary recalculates using its rootTarget

        event.isTrusted = nativeEvent.isTrusted;
        if (event.type === 'pointerleave')
        {
            event.type = 'pointerout';
        }
        if (event.type.startsWith('mouse'))
        {
            event.type = event.type.replace('mouse', 'pointer');
        }
        if (event.type.startsWith('touch'))
        {
            event.type = TOUCH_TO_POINTER[event.type] || event.type;
        }

        return event;
    }

    /**
     * Transfers base & mouse event data from the `nativeEvent` to the federated event.
     * @param event
     * @param nativeEvent
     */
    private _transferMouseData(event: FederatedMouseEvent, nativeEvent: MouseEvent): void
    {
        event.isTrusted = nativeEvent.isTrusted;
        event.srcElement = nativeEvent.srcElement;
        event.timeStamp = performance.now();
        event.type = nativeEvent.type;

        event.altKey = nativeEvent.altKey;
        event.button = nativeEvent.button;
        event.buttons = nativeEvent.buttons;
        event.client.x = nativeEvent.clientX;
        event.client.y = nativeEvent.clientY;
        event.ctrlKey = nativeEvent.ctrlKey;
        event.metaKey = nativeEvent.metaKey;
        event.movement.x = nativeEvent.movementX;
        event.movement.y = nativeEvent.movementY;
        event.page.x = nativeEvent.pageX;
        event.page.y = nativeEvent.pageY;
        event.relatedTarget = null;
        event.shiftKey = nativeEvent.shiftKey;
    }
}

interface CrossCSSStyleDeclaration extends CSSStyleDeclaration
{
    msContentZooming: string;
    msTouchAction: string;
}

interface PixiPointerEvent extends PointerEvent
{
    isPrimary: boolean;
    width: number;
    height: number;
    tiltX: number;
    tiltY: number;
    pointerType: string;
    pointerId: number;
    pressure: number;
    twist: number;
    tangentialPressure: number;
    isNormalized: boolean;
    type: string;
}
