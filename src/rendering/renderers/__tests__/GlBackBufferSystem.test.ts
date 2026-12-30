import { GlBackBufferSystem } from '../gl/GlBackBufferSystem';
import { RenderTexture } from '../shared/texture/RenderTexture';
import { Texture } from '../shared/texture/Texture';
import { createIdFromString, releaseIdFromString } from '../shared/utils/createIdFromString';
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

    it('should destroy the big triangle shader and remove its listener from Texture.WHITE.source', () =>
    {
        const initialListeners = Texture.WHITE.source.listenerCount('change');
        const backBuffer = new GlBackBufferSystem({
            context: { supports: { msaa: true } },
        } as WebGLRenderer);

        backBuffer.init();

        const shader = backBuffer['_bigTriangleShader'];
        const program = shader.glProgram;
        const sourceKey = `${program.vertex}:${program.fragment}`;
        const initialProgramKey = program._key;

        expect(Texture.WHITE.source.listenerCount('change')).toEqual(initialListeners + 1);

        backBuffer.destroy();

        expect(backBuffer['_bigTriangleShader']).toBeNull();
        expect(shader._destroyed).toEqual(true);
        expect(Texture.WHITE.source.destroyed).toEqual(false);
        expect(Texture.WHITE.source.listenerCount('change')).toEqual(initialListeners);
        expect(createIdFromString(sourceKey, 'gl-program')).not.toEqual(initialProgramKey);
        releaseIdFromString(sourceKey);
    });
});
