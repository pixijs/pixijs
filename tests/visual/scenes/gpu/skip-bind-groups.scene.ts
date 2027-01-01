import { BindGroup, Buffer, BufferUsage, Geometry, Shader, State, UniformGroup } from '~/rendering';
import { RenderContainer } from '~/scene';

import type { TestScene } from '../../types';
import type { Renderer, WebGPURenderer } from '~/rendering';
import type { Container } from '~/scene';

// A run of draws that binds its shared group once with encoder.setBindGroup, then draws with
// skipBindGroups: the left triangle with draw(), the right with drawIndirect(). The shader's own
// group 0 holds red and the group the caller bound holds green, so a draw that binds the shader's
// groups anyway turns its triangle red.
export const scene: TestScene = {
    it: 'should keep the bind groups the caller set when draws skip binding them',
    renderers: ['webgpu'],
    create: async (scene: Container) =>
    {
        const triangle = (x: number) => new Geometry({
            attributes: {
                aPosition: [
                    x - 0.3, -0.3,
                    x + 0.3, -0.3,
                    x, 0.3,
                ],
            },
        });
        const left = triangle(-0.5);
        const right = triangle(0.5);

        const red = new UniformGroup({
            uColor: { value: new Float32Array([1, 0, 0, 1]), type: 'vec4<f32>' },
        });
        const green = new UniformGroup({
            uColor: { value: new Float32Array([0, 1, 0, 1]), type: 'vec4<f32>' },
        });

        const shader = Shader.from({
            gpu: {
                vertex: {
                    entryPoint: 'main',
                    source: /* wgsl */`
                        @vertex
                        fn main(@location(0) aPosition: vec2<f32>) -> @builtin(position) vec4<f32> {
                            return vec4<f32>(aPosition, 0.0, 1.0);
                        };
                    `,
                },
                fragment: {
                    entryPoint: 'main',
                    source: /* wgsl */`
                        struct Globals { uColor: vec4<f32> };
                        @group(0) @binding(0) var<uniform> g: Globals;

                        @fragment
                        fn main() -> @location(0) vec4<f32> {
                            return g.uColor;
                        }
                    `,
                },
            },
            groups: { 0: new BindGroup({ 0: red }) },
        });

        const shared = new BindGroup({ 0: green });
        // vertex count, instance count, first vertex, first instance
        const drawArgs = new Buffer({ data: new Uint32Array([3, 1, 0, 0]), usage: BufferUsage.INDIRECT });
        const state = State.for2d();

        const container = new RenderContainer((renderer: Renderer) =>
        {
            const gpuRenderer = renderer as WebGPURenderer;
            const encoder = gpuRenderer.encoder;

            gpuRenderer.ubo.updateUniformGroup(green);
            encoder.setBindGroup(0, shared, shader.gpuProgram);

            encoder.draw({ geometry: left, shader, state, skipBindGroups: true });
            encoder.drawIndirect({
                geometry: right,
                shader,
                state,
                skipBindGroups: true,
                indirectBuffer: gpuRenderer.buffer.getGPUBuffer(drawArgs),
                indirectOffset: 0,
            });
        });

        scene.addChild(container);
    },
};
