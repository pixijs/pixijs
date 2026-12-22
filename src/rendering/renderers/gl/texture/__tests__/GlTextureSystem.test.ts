import { BufferImageSource } from '../../../shared/texture/sources/BufferImageSource';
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

    describe('binding a texture its unit already holds', () =>
    {
        const RED = [255, 0, 0, 255];
        const GREEN = [0, 255, 0, 255];
        const BLUE = [0, 0, 255, 255];

        function pixelTexture(color: number[])
        {
            return new Texture({
                source: new BufferImageSource({
                    resource: new Uint8Array(color), width: 1, height: 1, format: 'rgba8unorm',
                }),
            });
        }

        const readPixel = (texture: Texture) => Array.from(renderer.texture.getPixels(texture).pixels);

        it('should make the unit active, so the next GL call reaches that texture', async () =>
        {
            renderer = await getWebGLRenderer();

            const gl = renderer.gl;
            const target = pixelTexture(RED);
            const other = pixelTexture(BLUE);

            renderer.texture.bind(target, 0);
            renderer.texture.bind(other, 1);
            renderer.texture.bind(target, 0);

            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(GREEN));

            expect(readPixel(target)).toEqual(GREEN);
            expect(readPixel(other)).toEqual(BLUE);
        });

        it('should copy a render target into the destination, not the last texture bound', async () =>
        {
            renderer = await getWebGLRenderer();

            const from = pixelTexture(GREEN);
            const target = pixelTexture(RED);
            const other = pixelTexture(BLUE);
            const renderTarget = renderer.renderTarget.getRenderTarget(from);

            // creates the framebuffer first, as that binds the source texture to unit 0
            renderer.renderTarget.getGpuRenderTarget(renderTarget);

            renderer.texture.bind(target, 0);
            renderer.texture.bind(other, 1);

            renderer.renderTarget.copyToTexture(
                renderTarget, target, { x: 0, y: 0 }, { width: 1, height: 1 }, { x: 0, y: 0 }
            );

            expect(readPixel(target)).toEqual(GREEN);
            expect(readPixel(other)).toEqual(BLUE);
        });
    });
});
