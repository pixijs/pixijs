import { RenderTarget } from '../shared/renderTarget/RenderTarget';
import { RenderTexture } from '../shared/texture/RenderTexture';
import { TextureSource } from '../shared/texture/sources/TextureSource';
import { getWebGLRenderer } from '@test-utils';
import { Graphics } from '~/scene';

import type { WebGLRenderer } from '../gl/WebGLRenderer';

describe('GlRenderTargetAdaptor', () =>
{
    let renderer: WebGLRenderer;

    afterEach(() =>
    {
        renderer?.destroy();
        renderer = null;
    });

    it('should make a repeat destroyGpuRenderTarget a no-op', async () =>
    {
        renderer = await getWebGLRenderer({});

        const renderTarget = new RenderTarget({
            colorTextures: [new TextureSource({ width: 64, height: 64, antialias: true })],
            stencil: true,
        });

        renderer.renderTarget.bind({ target: renderTarget });
        renderer.renderTarget.finishRenderPass();

        const gpuRenderTarget = renderer.renderTarget.getGpuRenderTarget(renderTarget);

        // every delete branch needs something to free: the msaa view and resolve framebuffers and the
        // depth-stencil renderbuffer. The msaa colour renderbuffer belongs to the colour texture, not the target
        expect(gpuRenderTarget.msaa).toBe(true);
        expect(gpuRenderTarget.depthStencilRenderBuffer).toBeTruthy();

        const deleteFramebuffer = jest.spyOn(renderer.gl, 'deleteFramebuffer');
        const deleteRenderbuffer = jest.spyOn(renderer.gl, 'deleteRenderbuffer');
        const { adaptor } = renderer.renderTarget;

        adaptor.destroyGpuRenderTarget(gpuRenderTarget);

        expect(deleteFramebuffer).toHaveBeenCalledTimes(2);
        expect(deleteRenderbuffer).toHaveBeenCalledTimes(1);

        expect(() => adaptor.destroyGpuRenderTarget(gpuRenderTarget)).not.toThrow();

        expect(deleteFramebuffer).toHaveBeenCalledTimes(2);
        expect(deleteRenderbuffer).toHaveBeenCalledTimes(1);
        expect(gpuRenderTarget.framebuffer).toBeNull();
        expect(gpuRenderTarget.resolveTargetFramebuffer).toBeNull();
        expect(gpuRenderTarget.depthStencilRenderBuffer).toBeNull();
    });

    it.each(['rgba8unorm', 'bgra8unorm'] as const)('should draw into an antialiased %s render texture', async (format) =>
    {
        renderer = await getWebGLRenderer({ preferWebGLVersion: 2 });

        const gl = renderer.gl;
        const renderTexture = RenderTexture.create({ width: 8, height: 8, resolution: 1, format, antialias: true });

        // clear errors from renderer init so the assertion checks only the draw
        gl.getError();

        renderer.render({ container: new Graphics().rect(0, 0, 8, 8).fill(0xff0000), target: renderTexture });

        // the multisampled renderbuffer needs a sized format, or allocating it fails and the framebuffer is incomplete
        expect(gl.getError()).toBe(gl.NO_ERROR);
        expect(Array.from(renderer.extract.pixels(renderTexture).pixels.slice(0, 4))).toEqual([255, 0, 0, 255]);
    });
});
