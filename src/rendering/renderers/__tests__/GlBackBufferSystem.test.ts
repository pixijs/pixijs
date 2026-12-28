import { RenderTexture } from '../shared/texture/RenderTexture';
import { Texture } from '../shared/texture/Texture';
import { getWebGLRenderer } from '@test-utils';
import { Container } from '~/scene';

import type { WebGLRenderer } from '../gl/WebGLRenderer';

describe('GlBackBufferSystem', () =>
{
    it('should activate only when the target is a canvas element (rather than a render texture)', async () =>
    {
        const renderer = await getWebGLRenderer({}) as WebGLRenderer;
        const container = new Container();

        renderer.backBuffer.useBackBuffer = false;

        renderer.backBuffer['renderStart']({
            target: renderer.view.texture,
            container
        });

        expect(renderer.backBuffer['_useBackBufferThisRender']).toEqual(false);

        renderer.backBuffer.useBackBuffer = true;

        renderer.backBuffer['renderStart']({
            target: renderer.view.texture,
            container
        });

        expect(renderer.backBuffer['_useBackBufferThisRender']).toEqual(true);

        const texture = RenderTexture.create({
            width: 100,
            height: 100,
        });

        renderer.backBuffer['renderStart']({
            target: texture,
            container
        });

        expect(renderer.backBuffer['_useBackBufferThisRender']).toEqual(false);
    });

    it('should deactivate antialiasing if active', async () =>
    {
        const renderer = await getWebGLRenderer({ antialias: true, useBackBuffer: true }) as WebGLRenderer;

        const container = new Container();

        const options = {
            target: renderer.view.texture,
            container
        };

        renderer.backBuffer['renderStart']({
            target: renderer.view.texture,
            container
        });

        expect(renderer.gl.getContextAttributes().antialias).toEqual(false);
        expect(options.target.source.antialias).toEqual(true);
    });

    it('should destroy its own big triangle shader without affecting another renderer', async () =>
    {
        const departing = await getWebGLRenderer({}) as WebGLRenderer;
        const surviving = await getWebGLRenderer({}) as WebGLRenderer;
        const departingShader = departing.backBuffer['_bigTriangleShader'];
        const survivingShader = surviving.backBuffer['_bigTriangleShader'];
        const destroySpy = jest.spyOn(departingShader, 'destroy');

        departing.backBuffer.destroy();

        expect(destroySpy).toHaveBeenCalledTimes(1);
        expect(departing.backBuffer['_bigTriangleShader']).toBeNull();
        expect(departingShader.glProgram).toBeNull();
        expect(survivingShader.glProgram).not.toBeNull();
        expect(Texture.WHITE.source.destroyed).toBe(false);

        expect(() => departing.backBuffer.destroy()).not.toThrow();
    });
});
