import { DOMAdapter } from '../../../environment/adapter';
import { ExtensionType } from '../../../extensions/Extensions';
import { isWebKit } from '../../../utils/browser/isWebKit';
import { warn } from '../../../utils/logging/warn';

import type { System } from '../shared/system/System';
import type { GpuPowerPreference } from '../types';
import type { GpuExtensions } from './GpuExtensions';
import type { WebGPURenderer } from './WebGPURenderer';

/**
 * `adapter.info.vendor` of the tile-based GPUs measured to gain from never storing MSAA colour: Apple, Arm Mali,
 * Qualcomm Adreno and Imagination PowerVR. Intel (and by the same design NVIDIA and AMD) measured slower, as
 * restoring on reopen costs more there than loading from video memory.
 */
const tileBasedVendors = new Set(['apple', 'arm', 'qualcomm', 'img-tec']);

/**
 * The GPU object.
 * Contains the GPU adapter and device.
 * @category rendering
 * @advanced
 */
export interface GPU
{
    /** The GPU adapter */
    adapter: GPUAdapter;
    /** The GPU device */
    device: GPUDevice;
}

/**
 * Options for the WebGPU context.
 * @property {GpuPowerPreference} [powerPreference=default] - An optional hint indicating what configuration of GPU
 * is suitable for the WebGPU context, can be `'high-performance'` or `'low-power'`.
 * Setting to `'high-performance'` will prioritize rendering performance over power consumption,
 * while setting to `'low-power'` will prioritize power saving over rendering performance.
 * @property {boolean} [forceFallbackAdapter=false] - Force the use of the fallback adapter
 * @property {boolean} [tileBasedGpu] - Whether the GPU renders in tiles. Leave unset to judge it from
 * `adapter.info.vendor`.
 * @category rendering
 * @advanced
 */
export interface GpuContextOptions
{
    /**
     * An optional hint indicating what configuration of GPU is suitable for the WebGPU context,
     * can be `'high-performance'` or `'low-power'`.
     * Setting to `'high-performance'` will prioritize rendering performance over power consumption,
     * while setting to `'low-power'` will prioritize power saving over rendering performance.
     * @default undefined
     */
    powerPreference?: GpuPowerPreference;
    /**
     * Force the use of the fallback adapter
     * @default false
     */
    forceFallbackAdapter: boolean;
    /**
     * Whether the GPU renders in tiles. Decides whether antialiased targets discard their multisample colour
     * and restore it when a pass reopens them; see {@link GpuExtensions.tileBased}. Leave unset to judge it
     * from `adapter.info.vendor`, which a browser may leave empty. Set it only when you know the hardware
     * and have measured both paths on it.
     * @default undefined
     */
    tileBasedGpu?: boolean;
    /** Using shared device and adaptor from other engine */
    gpu?: GPU;
}

/**
 * System plugin to the renderer to manage the context.
 * @class
 * @category rendering
 * @advanced
 */
export class GpuDeviceSystem implements System<GpuContextOptions>
{
    /** @ignore */
    public static extension = {
        type: [
            ExtensionType.WebGPUSystem,
        ],
        name: 'device',
    } as const;

    /** The default options for the GpuDeviceSystem. */
    public static defaultOptions: GpuContextOptions = {
        /**
         * {@link WebGPUOptions.powerPreference}
         * @default default
         */
        powerPreference: undefined,
        /**
         * Force the use of the fallback adapter
         * @default false
         */
        forceFallbackAdapter: false,
        /**
         * {@link WebGPUOptions.tileBasedGpu}
         * @default undefined
         */
        tileBasedGpu: undefined,
    };

    /** The GPU device */
    public gpu: GPU;

    /** Optional WebGPU capabilities probed at init. Mirrors `renderer.context.extensions` on the WebGL side. */
    public extensions: GpuExtensions;

    private _renderer: WebGPURenderer;
    private _initPromise: Promise<void>;
    private _options: GpuContextOptions;

    /**
     * @param {WebGPURenderer} renderer - The renderer this System works for.
     */
    constructor(renderer: WebGPURenderer)
    {
        this._renderer = renderer;
    }

    public async init(options: GpuContextOptions): Promise<void>
    {
        if (this._initPromise) return this._initPromise;

        this._options = options;
        this._initPromise = (options.gpu ? Promise.resolve(options.gpu) : this._createDeviceAndAdaptor(options))
            .then((gpu) => this._setGpu(gpu));

        return this._initPromise;
    }

    private _setGpu(gpu: GPU): void
    {
        this.gpu = gpu;

        this.extensions = {
            // Safari 27.1+ loses the device when a command buffer is submitted while another holds an unsubmitted pass
            // on a transient (memoryless) texture: its lazy clear blits into it. WebKit main has the fix, so Safari 28
            // is clean. https://github.com/pixijs/pixijs/issues/12344
            transientAttachment:
                typeof (GPUTextureUsage as { TRANSIENT_ATTACHMENT?: number }).TRANSIENT_ATTACHMENT === 'number'
                && !isWebKit({ from: '27.1', before: '28' }),
            tileBased: this._options.tileBasedGpu ?? tileBasedVendors.has(gpu.adapter?.info?.vendor),
        };

        // a shared device belongs to the engine that created it, so only restore our own
        if (!this._options.gpu)
        {
            void gpu.device.lost
                .then(() => this._restoreDevice())
                .catch((e) => warn('WebGPU device was lost and could not be restored', e));
        }

        this._renderer.runners.contextChange.emit(this.gpu);
    }

    private async _restoreDevice(): Promise<void>
    {
        // the renderer was destroyed, so there is nothing to restore
        if (!this._renderer) return;

        const gpu = await this._createDeviceAndAdaptor(this._options);

        // destroyed while the new device was being requested
        if (!this._renderer)
        {
            gpu.device.destroy();

            return;
        }

        this._setGpu(gpu);
    }

    /**
     * Handle the context change event
     * @param gpu
     */
    protected contextChange(gpu: GPU): void
    {
        this._renderer.gpu = gpu;
    }

    /**
     * Helper class to create a WebGL Context
     * @param {object} options - An options object that gets passed in to the canvas element containing the
     *    context attributes
     * @see https://developer.mozilla.org/en/docs/Web/API/HTMLCanvasElement/getContext
     * @returns {WebGLRenderingContext} the WebGL context
     */
    private async _createDeviceAndAdaptor(options: GpuContextOptions): Promise<GPU>
    {
        // TODO we only need one of these..
        const adapter = await DOMAdapter.get().getNavigator().gpu.requestAdapter({
            powerPreference: options.powerPreference,
            forceFallbackAdapter: options.forceFallbackAdapter,
        });

        if (!adapter)
        {
            throw new Error('WebGPU not supported. No GPU adapter was returned by navigator.gpu.requestAdapter().');
        }

        const requiredFeatures = [
            'texture-compression-bc',
            'texture-compression-astc',
            'texture-compression-etc2',
            'indirect-first-instance',
            // more formats for TextureSource `storage`
            'bgra8unorm-storage',
            'texture-formats-tier1',
            // implied by texture-formats-tier1, but Firefox offers it without tier1; lets rg11b10ufloat be drawn into
            'rg11b10ufloat-renderable',
        ].filter((feature) => adapter.features.has(feature)) as GPUFeatureName[];

        const device = await adapter.requestDevice({
            requiredFeatures,
            requiredLimits: {
                maxSampledTexturesPerShaderStage: adapter.limits.maxSampledTexturesPerShaderStage,
                maxSamplersPerShaderStage: adapter.limits.maxSamplersPerShaderStage,
                // the spec default is 256; the adapter's own value is always supported and often smaller
                minUniformBufferOffsetAlignment: adapter.limits.minUniformBufferOffsetAlignment,
                // the spec defaults are 256 MiB and 128 MiB; a larger buffer is invalid, and so is every draw from it
                maxBufferSize: adapter.limits.maxBufferSize,
                maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
            },
        });

        return { adapter, device };
    }

    public destroy(): void
    {
        if (!this._options?.gpu)
        {
            this.gpu?.device.destroy();
        }

        this.gpu = null;
        this.extensions = null;
        this._renderer = null;
    }
}
