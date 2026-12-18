import { CanvasLimitsSystem } from '../../canvas/CanvasLimitsSystem';
import { GpuLimitsSystem } from '../../gpu/GpuLimitsSystem';
import { GlLimitsSystem } from '../GlLimitsSystem';

describe('LimitsSystem maxTextureSize', () =>
{
    it('reads MAX_TEXTURE_SIZE from the WebGL context', () =>
    {
        const gl = {
            MAX_TEXTURE_IMAGE_UNITS: 0x8872,
            MAX_TEXTURE_SIZE: 0x0D33,
            MAX_UNIFORM_BUFFER_BINDINGS: 0x8A2F,
            UNIFORM_BUFFER_OFFSET_ALIGNMENT: 0x8A34,
            FRAGMENT_SHADER: 0x8B30,
            COMPILE_STATUS: 0x8B81,
            getParameter: (pname: number) => (pname === 0x0D33 ? 4096 : 16),
            createShader: (): object => ({}),
            shaderSource: (): void => undefined,
            compileShader: (): void => undefined,
            getShaderParameter: () => true,
            deleteShader: (): void => undefined,
        };
        const renderer = { gl, context: { webGLVersion: 2 } };
        const limits = new GlLimitsSystem(renderer as any);

        limits.contextChange();

        expect(limits.maxTextureSize).toBe(4096);
    });

    it('reads maxTextureDimension2D from the WebGPU device', () =>
    {
        const device = {
            limits: {
                maxSampledTexturesPerShaderStage: 16,
                maxSamplersPerShaderStage: 16,
                maxTextureDimension2D: 8192,
                minUniformBufferOffsetAlignment: 256,
            },
            pushErrorScope: (): void => undefined,
            createShaderModule: (): object => ({}),
            createComputePipeline: (): object => ({}),
            popErrorScope: () => Promise.resolve(null),
        };
        const renderer = { device: { gpu: { device } } };
        const limits = new GpuLimitsSystem(renderer as any);

        limits.contextChange();

        expect(limits.maxTextureSize).toBe(8192);
    });

    it('reports no texture size limit for the canvas renderer', () =>
    {
        expect(new CanvasLimitsSystem().maxTextureSize).toBe(Infinity);
    });
});
