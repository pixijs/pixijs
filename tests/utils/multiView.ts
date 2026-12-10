import { Application } from '../../src/app/Application';
import { getApp } from './getApp';
import { getWebGLRenderer } from './getRenderer';

import type { ApplicationOptions } from '../../src/app/Application';
import type { RenderView, RenderViewOptions } from '../../src/app/RenderView';
import type { WebGLOptions, WebGLRenderer } from '../../src/rendering/renderers/gl/WebGLRenderer';
import type { CanvasView, CanvasViewOptions } from '../../src/rendering/renderers/shared/view/CanvasView';
import type { Renderer } from '../../src/rendering/renderers/types';

/** Anything a test puts on the page or creates that must be gone before the next test */
type Tracked = Element | Application | Renderer;

const tracked: Tracked[] = [];

/**
 * Tracks an application, renderer or page element for {@link cleanupAfterEach} to destroy or remove
 *
 * An application or renderer is destroyed with `removeView: true`, which also takes its main canvas off the
 * page. One the test already destroyed is skipped.
 * @param item - the application, renderer or element to clean up after the test
 * @returns the same item, so creation and tracking fit on one line
 */
export function trackForCleanup<T extends Tracked>(item: T): T
{
    tracked.push(item);

    return item;
}

function cleanupTracked(): void
{
    // destroy renderers before removing canvases so no view outlives its canvas on the page
    for (let i = tracked.length - 1; i >= 0; i--)
    {
        const item = tracked[i];

        if (item instanceof Element) continue;

        if (item instanceof Application)
        {
            if (item.renderer) item.destroy({ removeView: true });
        }
        else if (item.renderPipes)
        {
            item.destroy({ removeView: true });
        }
    }

    for (const item of tracked)
    {
        if (item instanceof Element) item.remove();
    }

    tracked.length = 0;
}

/**
 * Registers an `afterEach` that destroys every tracked application and renderer and removes every tracked
 * element, so a failed assertion can't leave a renderer or canvas behind for later tests
 *
 * Call it once at the top of a test file or `describe`. {@link createCanvas}, {@link attachCanvas} and the
 * multi-view setups track what they create; pass anything else to {@link trackForCleanup}.
 */
export function cleanupAfterEach(): void
{
    afterEach(cleanupTracked);
}

/** Where a test canvas sits on the page and how big it is, in CSS pixels */
export interface TestCanvasOptions
{
    /**
     * Client x of the canvas's left edge
     * @default 0
     */
    left?: number;
    /**
     * Client y of the canvas's top edge
     * @default 0
     */
    top?: number;
    /**
     * CSS width of the canvas
     * @default 100
     */
    width?: number;
    /**
     * CSS height of the canvas
     * @default 100
     */
    height?: number;
}

/**
 * Fixes a canvas at a client position with a CSS size, appends it to the document and tracks it for
 * {@link cleanupAfterEach}
 *
 * Leaves the backing size alone, so it suits a renderer's own canvas.
 * @param canvas - the canvas to place
 * @param options - its client position and CSS size
 * @returns the same canvas
 */
export function attachCanvas<C extends HTMLCanvasElement>(canvas: C, options: TestCanvasOptions = {}): C
{
    const { left = 0, top = 0, width = 100, height = 100 } = options;

    canvas.style.cssText = `position: fixed; left: ${left}px; top: ${top}px; width: ${width}px; height: ${height}px;`;
    document.body.appendChild(canvas);

    return trackForCleanup(canvas);
}

/**
 * Creates a canvas fixed at a client position, appended to the document and tracked for
 * {@link cleanupAfterEach}
 *
 * Its backing size equals its CSS size, so a view registered on it starts at resolution 1 and client
 * coordinates map one to one onto it.
 * @param options - its client position and CSS size
 * @returns the new canvas
 */
export function createCanvas(options: TestCanvasOptions = {}): HTMLCanvasElement
{
    const { width = 100, height = 100 } = options;
    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;

    return attachCanvas(canvas, options);
}

/**
 * Reads one pixel of a canvas, in backing-store pixels
 *
 * Copies the canvas into a 2D scratch canvas first, so it reads a canvas WebGL multiView presents through a
 * 2D context and a WebGPU canvas alike.
 * @param canvas - the canvas to read
 * @param x - the pixel's x in backing-store pixels
 * @param y - the pixel's y in backing-store pixels
 * @returns the pixel as `[r, g, b, a]`, each 0 to 255
 */
export function readPixel(canvas: HTMLCanvasElement, x: number, y: number): number[]
{
    const scratch = document.createElement('canvas');

    scratch.width = canvas.width;
    scratch.height = canvas.height;

    const context = scratch.getContext('2d');

    context.drawImage(canvas, 0, 0);

    return [...context.getImageData(x, y, 1, 1).data];
}

/**
 * Creates a native `PointerEvent` as a browser fires it for a mouse: bubbling, primary, pointer id 1
 *
 * Dispatch a down or over on the canvas, a move on the document and an up on the canvas or the document.
 * @param type - the event type, such as `pointerdown`
 * @param init - the client position and any field to override
 * @returns the event, ready to dispatch
 */
export function pointerEvent(type: string, init: PointerEventInit = {}): PointerEvent
{
    return new PointerEvent(type, {
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        bubbles: true,
        ...init,
    });
}

/**
 * Options for {@link setupMultiViewRenderer} and {@link setupMultiViewApp}
 * @typeParam O - the renderer or application init options
 * @typeParam V - the options each added view takes
 */
export interface MultiViewSetupOptions<O, V>
{
    /**
     * How many canvases to add besides the main one
     * @default 1
     */
    views?: number;
    /**
     * Init options, always with `multiView: true`
     *
     * `width` and `height` (default 100) size every canvas, the main one included.
     */
    options?: Partial<O>;
    /** Options passed to every `addView` call, except the canvas */
    viewOptions?: Omit<V, 'canvas'>;
}

/** What {@link setupMultiViewRenderer} returns; `canvases[i]` backs `views[i]` and index 0 is the main view */
export interface RendererMultiViewSetup
{
    /** The WebGL renderer, created with `multiView: true` */
    renderer: WebGLRenderer;
    /** Every canvas on the page, the main one first */
    canvases: HTMLCanvasElement[];
    /** Every registered view, the main one first */
    views: CanvasView[];
}

/** What {@link setupMultiViewApp} returns; `canvases[i]` backs `views[i]` and index 0 is the primary view */
export interface AppMultiViewSetup
{
    /** The application, created with `multiView: true` */
    app: Application;
    /** Every canvas on the page, the primary one first */
    canvases: HTMLCanvasElement[];
    /** Every render view, the primary one first */
    views: RenderView[];
}

/**
 * Client x of canvas `index` in a setup's row; 100px gaps keep any two canvases apart
 * @param index - the canvas's place in the row, 0 for the main canvas
 * @param width - the CSS width of every canvas in the row
 */
function columnLeft(index: number, width: number): number
{
    return index * (width + 100);
}

/**
 * Creates a WebGL renderer with `multiView: true` and registers more canvases with `renderer.addView`
 *
 * Every canvas is on the page and tracked for {@link cleanupAfterEach}, laid out in a row along the top: canvas
 * `i` has its left edge at client x `i * (width + 100)`. Nothing is rendered; each view needs a render
 * before events or overlays see its scene.
 * @param setup - how many views to add and the options for the renderer and each view
 * @returns the renderer, its canvases and its views
 */
export async function setupMultiViewRenderer(
    setup: MultiViewSetupOptions<WebGLOptions, CanvasViewOptions> = {}
): Promise<RendererMultiViewSetup>
{
    const { views: count = 1, options = {}, viewOptions = {} } = setup;
    const { width = 100, height = 100 } = options;
    const renderer = trackForCleanup(await getWebGLRenderer({ ...options, width, height, multiView: true }));
    const canvases = [attachCanvas(renderer.canvas as HTMLCanvasElement, { width, height })];

    for (let i = 1; i <= count; i++)
    {
        const canvas = createCanvas({ left: columnLeft(i, width), width, height });

        renderer.addView({ ...viewOptions, canvas });
        canvases.push(canvas);
    }

    return { renderer, canvases, views: [...renderer.views] };
}

/**
 * Creates an application with `multiView: true` and adds more canvases with `app.addView`
 *
 * Every canvas is on the page and tracked for {@link cleanupAfterEach}, laid out in a row along the top: canvas
 * `i` has its left edge at client x `i * (width + 100)`. Each added view gets its own stage unless
 * `viewOptions.stage` says otherwise. Nothing is rendered until `app.render()` or the ticker runs.
 * @param setup - how many views to add and the options for the application and each view
 * @returns the application, its canvases and its views
 */
export async function setupMultiViewApp(
    setup: MultiViewSetupOptions<ApplicationOptions, RenderViewOptions> = {}
): Promise<AppMultiViewSetup>
{
    const { views: count = 1, options = {}, viewOptions = {} } = setup;
    const { width = 100, height = 100 } = options;
    const app = trackForCleanup(await getApp({ ...options, width, height, multiView: true }));
    const canvases = [attachCanvas(app.canvas as HTMLCanvasElement, { width, height })];

    for (let i = 1; i <= count; i++)
    {
        const canvas = createCanvas({ left: columnLeft(i, width), width, height });

        app.addView({ ...viewOptions, canvas });
        canvases.push(canvas);
    }

    return { app, canvases, views: [...app.views] };
}
