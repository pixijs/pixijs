import { isIntegerFormat } from '../../shared/texture/utils/isIntegerFormat';

import type { RgbaArray } from '../../../../color/Color';
import type { RenderTarget } from '../../shared/renderTarget/RenderTarget';
import type { WebGPURenderer } from '../WebGPURenderer';

/** 8 colour attachments at most, then the depth value */
const uniformFloats = (8 * 4) + 4;

/**
 * Clears part of a render target. A WebGPU `loadOp: 'clear'` always covers the whole attachment, so this
 * draws the clear values over the pass's viewport instead, with no blending and no depth or stencil test.
 * @category rendering
 * @ignore
 */
export class GpuFrameClear
{
    private readonly _device: GPUDevice;
    private readonly _pipelineLayout: GPUPipelineLayout;
    private readonly _bindGroup: GPUBindGroup;
    private readonly _buffer: GPUBuffer;
    private readonly _data = new Float32Array(uniformFloats);
    private readonly _pipelines: Record<string, GPURenderPipeline> = Object.create(null);

    constructor(renderer: WebGPURenderer)
    {
        this._device = renderer.gpu.device;
        this._buffer = this._device.createBuffer({
            label: 'frame-clear',
            size: uniformFloats * 4,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        const layout = this._device.createBindGroupLayout({
            entries: [{
                binding: 0,
                visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
                buffer: {},
            }],
        });

        this._bindGroup = this._device.createBindGroup({
            layout,
            entries: [{ binding: 0, resource: { buffer: this._buffer } }],
        });
        this._pipelineLayout = this._device.createPipelineLayout({ bindGroupLayouts: [layout] });
    }

    /**
     * Draws the clear values over the current viewport. Must be the first draw of the pass after the viewport
     * is set. The values are uploaded to one buffer, so it can only be used once per submit.
     * @param pass - the pass that was just begun
     * @param renderTarget - the target the pass renders to
     * @param sampleCount - the sample count of the pass
     * @param colors - the colour for each attachment, or null to keep what the attachment has
     * @param depth - the depth to clear to, or null to keep it
     * @param stencil - the stencil value to clear to, or null to keep it
     */
    public draw(
        pass: GPURenderPassEncoder,
        renderTarget: RenderTarget,
        sampleCount: number,
        colors: (RgbaArray | null)[],
        depth: number | null,
        stencil: number | null,
    ): void
    {
        const data = this._data;

        colors.forEach((color, i) => color && data.set(color, i * 4));
        data[32] = depth ?? 0;

        this._device.queue.writeBuffer(this._buffer, 0, data);

        const depthStencilFormat = renderTarget.depthStencilAttachment?.texture.format;
        let key = `${sampleCount}|${depthStencilFormat}|${depth !== null}|${stencil !== null}`;

        renderTarget.colorAttachments.forEach((attachment, i) =>
        {
            key += `|${attachment.texture.format}:${!!colors[i]}`;
        });

        pass.setPipeline(this._pipelines[key] ??= this._createPipeline(
            renderTarget, sampleCount, colors, depth !== null, stencil !== null
        ));
        pass.setBindGroup(0, this._bindGroup);
        if (stencil) pass.setStencilReference(stencil);
        pass.draw(3);
        if (stencil) pass.setStencilReference(0);
    }

    public destroy(): void
    {
        this._buffer.destroy();
    }

    private _createPipeline(
        renderTarget: RenderTarget,
        sampleCount: number,
        colors: (RgbaArray | null)[],
        clearsDepth: boolean,
        clearsStencil: boolean,
    ): GPURenderPipeline
    {
        const formats = renderTarget.colorAttachments.map((attachment) => attachment.texture.format);
        const module = this._device.createShaderModule({ label: 'frame-clear', code: this._getSource(formats) });
        const depthStencilFormat = renderTarget.depthStencilAttachment?.texture.format;
        let depthStencil: GPUDepthStencilState;

        if (depthStencilFormat)
        {
            depthStencil = { format: depthStencilFormat };

            if (depthStencilFormat.includes('depth'))
            {
                depthStencil.depthWriteEnabled = clearsDepth;
                depthStencil.depthCompare = 'always';
            }

            if (clearsStencil)
            {
                depthStencil.stencilFront = { passOp: 'replace' };
                depthStencil.stencilBack = { passOp: 'replace' };
            }
            else
            {
                depthStencil.stencilWriteMask = 0;
            }
        }

        return this._device.createRenderPipeline({
            label: 'frame-clear',
            layout: this._pipelineLayout,
            vertex: { module, entryPoint: 'vertexMain' },
            // a depth only target has no colour to write
            fragment: formats.length ? {
                module,
                entryPoint: 'fragmentMain',
                targets: formats.map((format, i) => ({ format, writeMask: colors[i] ? GPUColorWrite.ALL : 0 })),
            } : undefined,
            depthStencil,
            multisample: { count: sampleCount },
        });
    }

    private _getSource(formats: string[]): string
    {
        const types = formats.map((format) =>
        {
            if (!isIntegerFormat(format as any)) return 'f32';

            return format.includes('uint') ? 'u32' : 'i32';
        });

        const fragment = /* wgsl */ `
            struct Output {
                ${types.map((type, i) => `@location(${i}) color${i}: vec4<${type}>,`).join('\n')}
            };

            @fragment
            fn fragmentMain() -> Output {
                var output: Output;

                ${types.map((type, i) => `output.color${i} = vec4<${type}>(clear.colors[${i}]);`).join('\n')}

                return output;
            }
        `;

        return /* wgsl */ `
            struct Clear {
                colors: array<vec4<f32>, 8>,
                depth: vec4<f32>,
            };

            @group(0) @binding(0) var<uniform> clear: Clear;

            @vertex
            fn vertexMain(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
                let pos = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));

                return vec4<f32>(pos[i], clear.depth.x, 1.0);
            }

            ${types.length ? fragment : ''}
        `;
    }
}
