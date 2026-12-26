import { DOMAdapter } from '../../../environment/adapter';
import { CanvasPool } from '../../../rendering/renderers/shared/texture/CanvasPool';
import { TextureSource } from '../../../rendering/renderers/shared/texture/sources/TextureSource';
import { imageContexts } from '../canvas/utils/getCanvasFillStyle';

import type { ICanvas } from '../../../environment/canvas/ICanvas';
import type { WebGPURenderer } from '../../../rendering/renderers/gpu/WebGPURenderer';
import type { CanvasAndContext } from '../../../rendering/renderers/shared/texture/CanvasPool';

const stagingSize = 1024;
const maxCanvasArea = 512 * 128;
/** below this many canvases, one copy each is faster than the staging canvas */
const minStagedCount = 3;

/**
 * Uploads many small text canvases to their WebGPU textures with a single canvas copy.
 *
 * In Chromium, `copyExternalImageToTexture` has a high fixed cost, whatever the size of the canvas. So the canvases are
 * collected on one staging canvas, which is copied once and then split into the textures on the GPU.
 * @internal
 */
export class GpuTextUploadBatch
{
    private readonly _renderer: WebGPURenderer;
    private readonly _waiting: { canvasAndContext: CanvasAndContext, source: TextureSource }[] = [];
    private readonly _staged: { source: TextureSource, x: number, y: number }[] = [];
    // not from the pools: a pooled canvas can keep a shadow, and an unsent render pass can still read a pooled texture
    private _staging: CanvasAndContext;
    private _stagingSource: TextureSource;
    private _x = 0;
    private _y = 0;
    private _rowHeight = 0;

    constructor(renderer: WebGPURenderer)
    {
        this._renderer = renderer;
    }

    public accepts({ canvas: { width, height }, context }: CanvasAndContext): boolean
    {
        // an image from another site taints a canvas, and that would taint the staging canvas too
        return width <= stagingSize && height <= stagingSize && width * height <= maxCanvasArea
            && !imageContexts.has(context);
    }

    /**
     * Adds a canvas, which goes back to the canvas pool when the batch no longer needs it.
     * @param canvasAndContext - The canvas to upload
     * @param source - The source to upload it to, the same size as the canvas
     */
    public add(canvasAndContext: CanvasAndContext, source: TextureSource): void
    {
        this._waiting.push({ canvasAndContext, source });

        if (!this._staged.length && this._waiting.length < minStagedCount) return;

        for (const waiting of this._waiting.splice(0))
        {
            this._stage(waiting.canvasAndContext.canvas, waiting.source);
            CanvasPool.returnCanvasAndContext(waiting.canvasAndContext);
        }
    }

    /** Uploads everything added so far. Call it before other code can use the textures. */
    public flush(): void
    {
        for (const { canvasAndContext, source } of this._waiting.splice(0))
        {
            this._copyCanvas(canvasAndContext.canvas, source, source.pixelHeight);
            CanvasPool.returnCanvasAndContext(canvasAndContext);
        }

        if (this._staged.length) this._flushStaging();
    }

    public destroy(): void
    {
        this._stagingSource?.destroy();
    }

    private _stage(canvas: ICanvas, source: TextureSource): void
    {
        const { width, height } = canvas;

        if (this._x + width > stagingSize)
        {
            this._x = 0;
            this._y += this._rowHeight;
            this._rowHeight = 0;
        }

        if (this._y + height > stagingSize) this._flushStaging();

        if (!this._staging)
        {
            const stagingCanvas = DOMAdapter.get().createCanvas(stagingSize, stagingSize);

            this._staging = { canvas: stagingCanvas, context: stagingCanvas.getContext('2d') };
        }

        this._staging.context.drawImage(canvas as CanvasImageSource, this._x, this._y);
        this._staged.push({ source, x: this._x, y: this._y });

        this._x += width;
        this._rowHeight = Math.max(this._rowHeight, height);
    }

    private _flushStaging(): void
    {
        const { texture: textureSystem, gpu: { device } } = this._renderer;
        const staged = this._staged.splice(0);
        const staging = this._staging;
        const height = this._y + this._rowHeight;
        const { format } = staged[0].source;

        // a tainted canvas stays tainted, so the staging canvas is only used again after its copy worked
        this._staging = null;
        this._x = this._y = this._rowHeight = 0;

        if (this._stagingSource?.format !== format)
        {
            this._stagingSource?.destroy();
            this._stagingSource = new TextureSource({
                width: stagingSize,
                height: stagingSize,
                resolution: 1,
                format,
                autoGenerateMipmaps: false,
            });
        }

        const texture = this._copyCanvas(staging.canvas, this._stagingSource, height);
        const commandEncoder = device.createCommandEncoder();

        for (const { source, x, y } of staged)
        {
            commandEncoder.copyTextureToTexture(
                { texture, origin: { x, y } },
                { texture: textureSystem.getGpuSource(source) },
                { width: source.pixelWidth, height: source.pixelHeight }
            );
        }

        device.queue.submit([commandEncoder.finish()]);

        staging.context.clearRect(0, 0, stagingSize, stagingSize);
        this._staging = staging;
    }

    private _copyCanvas(canvas: ICanvas, source: TextureSource, height: number): GPUTexture
    {
        const texture = this._renderer.texture.getGpuSource(source);

        this._renderer.gpu.device.queue.copyExternalImageToTexture(
            { source: canvas as HTMLCanvasElement },
            { texture, premultipliedAlpha: true },
            { width: canvas.width, height }
        );

        return texture;
    }
}
