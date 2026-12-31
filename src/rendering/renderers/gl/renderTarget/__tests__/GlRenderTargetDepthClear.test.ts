import { Geometry } from '../../../shared/geometry/Geometry';
import { RenderTarget } from '../../../shared/renderTarget/RenderTarget';
import { Shader } from '../../../shared/shader/Shader';
import { State } from '../../../shared/state/State';
import { TextureSource } from '../../../shared/texture/sources/TextureSource';
import { Texture } from '../../../shared/texture/Texture';
import { getWebGLRenderer } from '@test-utils';
import { Container, Graphics, Mesh, Sprite } from '~/scene';

import type { WebGLRenderer } from '../../WebGLRenderer';

const glShader = {
    vertex: `#version 300 es
        precision highp float;
        in vec2 aPosition;
        uniform float uDepth;
        void main() { gl_Position = vec4(aPosition, uDepth, 1.0); }
    `,
    fragment: `#version 300 es
        precision highp float;
        uniform vec4 uTestColor;
        out vec4 fragColor;
        void main() { fragColor = uTestColor; }
    `,
};

function quad(coords: number[], color: number[], depth: number): Mesh<Geometry, Shader>
{
    const state = new State();

    state.depthTest = true;
    state.depthMask = true;
    state.blendMode = 'none';

    return new Mesh({
        geometry: new Geometry({ attributes: { aPosition: coords } }),
        shader: Shader.from({
            gl: glShader,
            resources: {
                uniforms: {
                    uTestColor: { value: color, type: 'vec4<f32>' },
                    uDepth: { value: depth, type: 'f32' },
                },
            },
        }),
        state,
    });
}

function pixelAt(renderer: WebGLRenderer, texture: Texture, x: number, y: number): number[]
{
    const { pixels } = renderer.extract.pixels(texture);
    const i = ((y * 128) + x) * 4;

    return Array.from(pixels.slice(i, i + 4));
}

describe('GlRenderTargetAdaptor depth clear', () =>
{
    it('should clear the depth buffer even when 2D rendering has disabled depth writes', async () =>
    {
        const renderer = (await getWebGLRenderer({ width: 128, height: 128 })) as WebGLRenderer;

        const colorTexture = new Texture({
            source: new TextureSource({
                width: 128, height: 128, resolution: 1, mipLevelCount: 1, autoGenerateMipmaps: false,
            }),
        });
        const renderTarget = new RenderTarget({
            colorTextures: [colorTexture],
            depthStencilTexture: new TextureSource({
                width: 128, height: 128, resolution: 1, format: 'depth24plus-stencil8',
                mipLevelCount: 1, autoGenerateMipmaps: false,
            }),
            depth: true,
            stencil: true,
        });

        // near quad drawn FIRST: if the depth test is broken, paint order would
        // make the far quad win the overlap instead — the test discriminates.
        const near = quad([-1, -1, 0.5, -1, 0.5, 1, -1, -1, 0.5, 1, -1, 1], [0, 0, 1, 1], 0.2);
        const far = quad([-0.5, -1, 1, -1, 1, 1, -0.5, -1, 1, 1, -0.5, 1], [1, 1, 0, 1], 0.8);

        // frame 1: near writes 0.2 into the overlap region's depth
        renderer.render({ target: renderTarget, container: near, clear: true, clearColor: [0, 0, 0, 1] });
        renderer.render({ target: renderTarget, container: far, clear: false });

        expect(pixelAt(renderer, colorTexture, 64, 64)).toEqual([0, 0, 255, 255]); // near wins overlap
        expect(pixelAt(renderer, colorTexture, 120, 64)).toEqual([255, 255, 0, 255]); // far-only region

        // 2D UI pass to screen — State.for2d() leaves gl.depthMask disabled
        renderer.render({ container: new Graphics().rect(0, 0, 10, 10).fill(0x00ffff) });

        // frame 2: the clear must reset frame 1's depth or far is wrongly occluded
        renderer.render({ target: renderTarget, container: far, clear: true, clearColor: [0, 0, 0, 1] });

        expect(pixelAt(renderer, colorTexture, 64, 64)).toEqual([255, 255, 0, 255]);
        expect(pixelAt(renderer, colorTexture, 120, 64)).toEqual([255, 255, 0, 255]);

        renderer.destroy();
    });
});

describe('GlRenderTargetAdaptor MSAA depth-stencil texture', () =>
{
    it('should depth test an antialiased target that has a depth-stencil texture', async () =>
    {
        const renderer = (await getWebGLRenderer({ width: 128, height: 128 })) as WebGLRenderer;
        const gl = renderer.gl;

        const renderTarget = new RenderTarget({
            width: 128,
            height: 128,
            antialias: true,
            depthStencilTexture: true,
        });
        const colorTexture = new Texture({ source: renderTarget.colorTexture });

        const near = quad([-1, -1, 0.5, -1, 0.5, 1, -1, -1, 0.5, 1, -1, 1], [0, 0, 1, 1], 0.2);
        const far = quad([-0.5, -1, 1, -1, 1, 1, -0.5, -1, 1, 1, -0.5, 1], [1, 1, 0, 1], 0.8);

        renderer.render({ target: renderTarget, container: near, clear: true, clearColor: [0, 0, 0, 1] });

        const glRenderTarget = renderer.renderTarget.getGpuRenderTarget(renderTarget);

        expect(glRenderTarget.msaa).toBe(true);

        gl.bindFramebuffer(gl.FRAMEBUFFER, glRenderTarget.framebuffer);
        expect(gl.checkFramebufferStatus(gl.FRAMEBUFFER)).toBe(gl.FRAMEBUFFER_COMPLETE);
        renderer.resetState();

        renderer.render({ target: renderTarget, container: far, clear: false });

        expect(pixelAt(renderer, colorTexture, 64, 64)).toEqual([0, 0, 255, 255]); // near wins overlap
        expect(pixelAt(renderer, colorTexture, 120, 64)).toEqual([255, 255, 0, 255]); // far-only region
        expect(gl.getError()).toBe(gl.NO_ERROR);

        renderer.destroy();
    });

    it('should copy depth out of an antialiased target', async () =>
    {
        const renderer = (await getWebGLRenderer({ width: 128, height: 128 })) as WebGLRenderer;
        const gl = renderer.gl;

        const renderTarget = new RenderTarget({
            width: 128,
            height: 128,
            antialias: true,
            depthStencilTexture: true,
        });
        const destination = new Texture({
            source: new TextureSource({
                width: 128, height: 128, resolution: 1, format: 'depth24plus-stencil8',
                mipLevelCount: 1, autoGenerateMipmaps: false,
            }),
        });

        const fullQuad = quad([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1], [1, 0, 0, 1], 0.2);

        renderer.render({ target: renderTarget, container: fullQuad });
        renderer.renderTarget.copyDepthTexture(
            renderTarget, destination, { x: 0, y: 0 }, { width: 128, height: 128 }, { x: 0, y: 0 },
        );

        expect(gl.getError()).toBe(gl.NO_ERROR);

        // a resolving blit can't move pixels, so an offset copy takes a different path
        renderer.renderTarget.copyDepthTexture(
            renderTarget, destination, { x: 32, y: 16 }, { width: 64, height: 64 }, { x: 16, y: 0 },
        );

        expect(gl.getError()).toBe(gl.NO_ERROR);

        renderer.destroy();
    });
});

describe('GlRenderTargetAdaptor depth texture feedback', () =>
{
    // WebGL drops a draw when one of the program's texture units holds a texture being drawn to. A depth texture
    // only counts with nearest filtering, as a linear one can't be sampled

    function redSprite(): Sprite
    {
        const sprite = new Sprite({ texture: Texture.WHITE, tint: 0xff0000 });

        sprite.setSize(128);

        return sprite;
    }

    it('should draw to a target after its depth texture has been sampled', async () =>
    {
        const renderer = (await getWebGLRenderer({ width: 128, height: 128 })) as WebGLRenderer;
        const renderTarget = new RenderTarget({
            width: 128,
            height: 128,
            depthStencilTexture: new TextureSource({
                width: 128, height: 128, format: 'depth24plus-stencil8', scaleMode: 'nearest',
            }),
        });

        renderer.render({ target: renderTarget, container: new Container() });

        // where a shader reading color and depth, such as fog, leaves the depth texture
        renderer.texture.bind(renderTarget.depthStencilTexture, 1);

        renderer.render({ target: renderTarget, container: redSprite() });

        expect(renderer.gl.getError()).toBe(renderer.gl.NO_ERROR);
        expect(pixelAt(renderer, new Texture({ source: renderTarget.colorTexture }), 64, 64)).toEqual([255, 0, 0, 255]);

        renderer.destroy();
    });

    it('should draw to a target that gains a depth texture after it was first drawn to', async () =>
    {
        const renderer = (await getWebGLRenderer({ width: 128, height: 128 })) as WebGLRenderer;
        const renderTarget = new RenderTarget({ width: 128, height: 128 });

        renderer.render({ target: renderTarget, container: new Container() });

        // the next texture is created on the active unit, and a sprite only replaces what is on unit 0
        renderer.texture.bind(Texture.WHITE, 5);
        renderTarget.ensureDepthStencilTexture();
        renderTarget.depthStencilTexture.scaleMode = 'nearest';

        renderer.render({ target: renderTarget, container: redSprite() });

        expect(renderer.gl.getError()).toBe(renderer.gl.NO_ERROR);
        expect(pixelAt(renderer, new Texture({ source: renderTarget.colorTexture }), 64, 64)).toEqual([255, 0, 0, 255]);

        renderer.destroy();
    });
});
