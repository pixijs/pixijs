import { Container } from '../../container/Container';
import { FillGradient } from '../shared/fill/FillGradient';
import { FillPattern } from '../shared/fill/FillPattern';
import { Graphics } from '../shared/Graphics';
import { GraphicsContext } from '../shared/GraphicsContext';
import '../init';
import { getWebGLRenderer } from '@test-utils';
import { Texture, TextureSource } from '~/rendering';

describe('Graphics Destroy', () =>
{
    it('should not throw when destroyed', () =>
    {
        const graphics = new Graphics();

        expect(() => graphics.destroy()).not.toThrow();
    });

    it('should not throw when destroying it context', () =>
    {
        const graphics = new Graphics();

        expect(() => graphics.destroy(true)).not.toThrow();
    });

    it('should clean up correctly on the pipe and system when destroyed', async () =>
    {
        const renderer = await getWebGLRenderer();

        const container = new Container();

        const graphics = new Graphics();

        graphics.context.rect(0, 0, 100, 100).fill(0xFF0000);

        container.addChild(graphics);

        renderer.render({ container });

        // we will lose this ref once its destroyed:
        const context = graphics.context;
        const gpuContextData = graphics.context._gpuData[renderer.uid];
        const spy = jest.spyOn(gpuContextData, 'destroy');

        graphics.destroy({ context: false });

        expect(graphics.context).toBeNull();
        expect(graphics._gpuData).toBeEmptyObject();
        expect(spy).not.toHaveBeenCalled();

        context.destroy(true);

        expect(spy).toHaveBeenCalledOnce();

        expect(context.instructions).toBeNull();
    });

    it('should clean up its fill when destroyed', async () =>
    {
        const renderer = await getWebGLRenderer();

        const container = new Container();

        const graphics = new Graphics();
        const fill = new FillGradient({});

        graphics.context.rect(0, 0, 100, 100).fill(fill);

        container.addChild(graphics);

        renderer.render({ container });

        // we will lose this ref once its destroyed:
        const context = graphics.context;

        graphics.destroy({ context: false });

        expect(fill.texture).not.toBeNull();
        expect(fill.transform).not.toBeNull();

        context.destroy(true);

        expect(fill.texture).toBeNull();
        expect(fill.transform).toBeNull();
        expect(fill.colorStops).toEqual([]);
        expect(fill.start).toBeNull();
        expect(fill.end).toBeNull();
        expect(fill.center).toBeNull();
        expect(fill.outerCenter).toBeNull();
    });

    it.each([undefined, false])('should destroy its own context (options: %j)', async (options) =>
    {
        const g = new Graphics();

        const context = g.context;

        // listen to function..
        const spy = jest.fn();

        context.on('destroy', spy);

        g.destroy(options);

        expect(spy).toHaveBeenCalled();
    });

    it('should free an owned context and its GPU data when destroying a parent recursively', async () =>
    {
        const renderer = await getWebGLRenderer();
        const container = new Container();
        const graphics = new Graphics().rect(0, 0, 10, 10).fill(0xFF0000);
        const context = graphics.context;

        context.batchMode = 'no-batch';
        container.addChild(graphics);

        try
        {
            renderer.render({ container });
            expect(context._gpuData[renderer.uid]).toBeDefined();

            container.destroy({ children: true });

            expect(context.destroyed).toBe(true);
            expect(context._gpuData[renderer.uid]).toBeUndefined();
        }
        finally
        {
            context.destroy();
            renderer.destroy();
        }
    });

    it('should free both the owned and the reassigned context when destroyed with context: true', async () =>
    {
        const renderer = await getWebGLRenderer();
        const graphics = new Graphics().rect(0, 0, 10, 10).fill(0xFF0000);
        const ownedContext = graphics.context;
        const replacementContext = new GraphicsContext().rect(0, 0, 10, 10).fill(0x00FF00);

        try
        {
            renderer.render({ container: graphics });
            graphics.context = replacementContext;
            renderer.render({ container: graphics });

            expect(ownedContext._gpuData[renderer.uid]).toBeDefined();
            expect(replacementContext._gpuData[renderer.uid]).toBeDefined();

            graphics.destroy({ context: true });

            expect(replacementContext.destroyed).toBe(true);
            expect(replacementContext._gpuData[renderer.uid]).toBeUndefined();
            expect(ownedContext.destroyed).toBe(true);
            expect(ownedContext._gpuData[renderer.uid]).toBeUndefined();
        }
        finally
        {
            ownedContext.destroy();
            replacementContext.destroy();
            renderer.destroy();
        }
    });

    it.each([false, true])('should destroy child fill and stroke textures (textureSource: %s)', (textureSource) =>
    {
        const fillSource = new TextureSource({ width: 2, height: 2 });
        const strokeSource = new TextureSource({ width: 2, height: 2 });
        const fillTexture = new Texture({ source: fillSource });
        const strokeTexture = new Texture({ source: strokeSource });
        const container = new Container();

        container.addChild(new Graphics().rect(0, 0, 10, 10)
            .fill({ texture: fillTexture })
            .stroke({ texture: strokeTexture, width: 1 }));

        container.destroy({ children: true, texture: true, textureSource });

        expect(fillTexture.destroyed).toBe(true);
        expect(strokeTexture.destroyed).toBe(true);
        expect(fillSource.destroyed).toBe(textureSource);
        expect(strokeSource.destroyed).toBe(textureSource);
    });

    it('should destroy a scene whose graphics share a fill pattern', () =>
    {
        const source = new TextureSource({ width: 2, height: 2 });
        const pattern = new FillPattern(new Texture({ source }), 'repeat');
        const container = new Container();

        container.addChild(
            new Graphics().rect(0, 0, 10, 10).fill(pattern).stroke({ fill: pattern, width: 1 }),
            new Graphics().rect(0, 0, 10, 10).fill(pattern),
        );

        container.destroy({ children: true, texture: true });

        expect(source.destroyed).toBe(true);
    });

    it('should unregister from its own context when the context is preserved', () =>
    {
        const graphics = new Graphics();
        const context = graphics.context;

        expect(context.listenerCount('update')).toBe(1);
        expect(context.listenerCount('unload')).toBe(1);

        graphics.destroy({ context: false });

        expect(context.destroyed).toBe(false);
        expect(context.listenerCount('update')).toBe(0);
        expect(context.listenerCount('unload')).toBe(0);
    });

    it.each([
        undefined,
        { children: true },
    ])('should not destroy its context if its managed externally (options: %j)', async (options) =>
    {
        const context = new GraphicsContext();

        const g = new Graphics(context);

        // listen to function..
        const spy = jest.fn();

        context.on('destroy', spy);

        expect(context.listenerCount('update')).toBe(1);
        expect(context.listenerCount('unload')).toBe(1);

        g.destroy(options);

        expect(spy).not.toHaveBeenCalled();
        expect(context.listenerCount('update')).toBe(0);
        expect(context.listenerCount('unload')).toBe(0);
    });

    it('should only unregister the destroyed graphics from a shared context', () =>
    {
        const context = new GraphicsContext();
        const graphicsA = new Graphics(context);
        const graphicsB = new Graphics(context);

        expect(context.listenerCount('update')).toBe(2);
        expect(context.listenerCount('unload')).toBe(2);

        graphicsA.destroy();

        expect(context.listenerCount('update')).toBe(1);
        expect(context.listenerCount('unload')).toBe(1);

        graphicsB.didViewUpdate = false;
        context.rect(0, 0, 10, 10).fill(0xFF0000);

        expect(graphicsB.didViewUpdate).toBe(true);

        graphicsB.destroy();

        expect(context.listenerCount('update')).toBe(0);
        expect(context.listenerCount('unload')).toBe(0);
    });
});
