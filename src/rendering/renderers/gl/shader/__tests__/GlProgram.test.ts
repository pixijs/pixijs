import { DOMAdapter } from '~/environment';
import { GlProgram } from '../GlProgram';
import { GlProgramData } from '../GlProgramData';
import { generateProgram } from '../program/generateProgram';

import type { Adapter } from '~/environment';
import type { GlRenderingContext } from '../context/GlRenderingContext';

const vertex = 'void main(){ gl_Position = vec4(0.0); }';
const fragment = 'void main(){ gl_FragColor = vec4(1.0); }';

describe('GlProgram', () =>
{
    beforeAll(() =>
    {
        DOMAdapter.set({
            createCanvas: () => ({ getContext: () => null }),
        } as unknown as Adapter);
    });

    it('should give the same key to identical shader sources', () =>
    {
        const a = new GlProgram({ vertex, fragment });
        const b = new GlProgram({ vertex, fragment });

        expect(a._key).toBe(b._key);
    });

    it('should give different keys when the shader sources differ', () =>
    {
        const a = new GlProgram({ vertex, fragment });
        const b = new GlProgram({ vertex, fragment: 'void main(){ gl_FragColor = vec4(0.5); }' });

        expect(a._key).not.toBe(b._key);
    });

    it('should include the precision and transform feedback options in the key', () =>
    {
        const a = new GlProgram({ vertex, fragment });
        const lowp = new GlProgram({ vertex, fragment, preferredFragmentPrecision: 'lowp' });
        const feedback = new GlProgram({
            vertex,
            fragment,
            transformFeedbackVaryings: { names: ['vOut'], bufferMode: 'separate' },
        });

        expect(a._key).not.toBe(lowp._key);
        expect(a._key).not.toBe(feedback._key);
    });
});

describe('GlProgramData', () =>
{
    it('should delete the WebGL program when destroyed', () =>
    {
        const webGLProgram = {} as WebGLProgram;
        let deleted: WebGLProgram | null = null;
        const gl = { deleteProgram: (program: WebGLProgram) => { deleted = program; } };
        const data = new GlProgramData(webGLProgram, {}, gl as any);

        data.destroy();

        expect(deleted).toBe(webGLProgram);
        expect(data.program).toBeNull();
    });

    it('should pass the GL context from generateProgram so destroyed programs are deleted', () =>
    {
        const webGLProgram = {} as WebGLProgram;
        let deleted: WebGLProgram | null = null;
        const linkStatus = 1;
        const gl = {
            VERTEX_SHADER: 2,
            FRAGMENT_SHADER: 3,
            LINK_STATUS: linkStatus,
            ACTIVE_ATTRIBUTES: 4,
            ACTIVE_UNIFORMS: 5,
            ACTIVE_UNIFORM_BLOCKS: 0,
            createShader: () => ({}),
            shaderSource: () => { /* noop */ },
            compileShader: () => { /* noop */ },
            createProgram: () => webGLProgram,
            attachShader: () => { /* noop */ },
            linkProgram: () => { /* noop */ },
            getProgramParameter: (program: WebGLProgram, pname: number) => (pname === linkStatus ? true : 0),
            deleteShader: () => { /* noop */ },
            getUniformLocation: () => null,
            deleteProgram: (program: WebGLProgram) => { deleted = program; },
        };
        const program = new GlProgram({ vertex, fragment });
        const data = generateProgram(gl as unknown as GlRenderingContext, program);

        data.destroy();

        expect(deleted).toBe(webGLProgram);
    });
});
