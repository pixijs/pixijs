import { TextureSource } from '../../../shared/texture/sources/TextureSource';
import { Texture } from '../../../shared/texture/Texture';
import { getWebGLRenderer } from '@test-utils';

import type { WebGLRenderer } from '../../WebGLRenderer';

describe('GlTextureSystem', () =>
{
    let renderer: WebGLRenderer;

    afterEach(() =>
    {
        renderer?.destroy();
        renderer = null;
    });

    it('should count the mip levels of a 3D texture along its depth', async () =>
    {
        renderer = await getWebGLRenderer({ preferWebGLVersion: 2 });

        const source = new TextureSource({ width: 2, height: 2, depth: 8, autoGenerateMipmaps: true });

        renderer.texture.initSource(source);

        expect(source.mipLevelCount).toBe(4);
    });

    it('should leave no GL error when creating or restyling a texture on WebGL1', async () =>
    {
        renderer = await getWebGLRenderer({ preferWebGLVersion: 1 });

        const gl = renderer.gl;

        expect(renderer.context.webGLVersion).toBe(1);

        // clear errors from renderer init so each assertion checks only its own step
        gl.getError();

        const source = new TextureSource({ width: 1, height: 1 });

        renderer.texture.initSource(source);

        expect(gl.getError()).toBe(gl.NO_ERROR);

        source.style.addressMode = 'repeat';
        source.style.update();

        expect(gl.getError()).toBe(gl.NO_ERROR);
    });

    // texture units in [0, count) that have no 2D texture bound
    function emptyUnits(gl: WebGL2RenderingContext | WebGLRenderingContext, count: number): number[]
    {
        const empty: number[] = [];

        for (let i = 0; i < count; i++)
        {
            gl.activeTexture(gl.TEXTURE0 + i);

            if (!gl.getParameter(gl.TEXTURE_BINDING_2D)) empty.push(i);
        }

        return empty;
    }

    it('should bind a texture to every batchable texture unit on context creation', async () =>
    {
        renderer = await getWebGLRenderer();

        // the batch shaders sample every one of these units; more than 16 on many GPUs (SwiftShader reports 32)
        expect(emptyUnits(renderer.gl, renderer.limits.maxBatchableTextures)).toEqual([]);
    });

    it('should leave the empty texture on a unit after unbinding a texture from it', async () =>
    {
        renderer = await getWebGLRenderer();

        const texture = new Texture({ source: new TextureSource({ width: 1, height: 1 }) });

        renderer.texture.bind(texture, 3);
        renderer.texture.unbind(texture);

        expect(emptyUnits(renderer.gl, renderer.limits.maxBatchableTextures)).toEqual([]);
    });
});
