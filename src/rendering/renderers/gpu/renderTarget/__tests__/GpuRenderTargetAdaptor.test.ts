import { CLEAR } from '../../../gl/const';
import { RenderTarget } from '../../../shared/renderTarget/RenderTarget';
import { CanvasSource } from '../../../shared/texture/sources/CanvasSource';
import { TextureSource } from '../../../shared/texture/sources/TextureSource';
import { Texture } from '../../../shared/texture/Texture';
import { GpuMsaaRestore } from '../GpuMsaaRestore';
import { describeLocalOnly, getWebGPURenderer } from '@test-utils';
import { DOMAdapter } from '~/environment';
import { AlphaFilter } from '~/filters';
import { Container, Graphics } from '~/scene';

import type { GpuMsaaTexture } from '../../texture/GpuMsaaTexture';
import type { GPUTextureGpuData } from '../../texture/GpuTextureSystem';
import type { WebGPURenderer } from '../../WebGPURenderer';
import type { GpuRenderTarget } from '../GpuRenderTarget';

/**
 * The samples a pass has already made for a texture: read from its GPU data, so nothing is made here.
 * @param renderer - the renderer that drew into the texture
 * @param source - the antialiased texture
 */
function samplesOf(renderer: WebGPURenderer, source: TextureSource): GpuMsaaTexture | null
{
    return (source._gpuData[renderer.uid] as GPUTextureGpuData)?.msaa ?? null;
}

function makeTarget(): RenderTarget
{
    return new RenderTarget({
        colorTextures: [new TextureSource({ width: 16, height: 16 })],
        depthStencilTexture: new TextureSource({ width: 16, height: 16, format: 'depth24plus-stencil8' }),
    });
}

function makeDepthTexture(): Texture
{
    return new Texture({
        source: new TextureSource({ width: 16, height: 16, format: 'depth24plus-stencil8' }),
    });
}

describeLocalOnly('GpuRenderTargetAdaptor copies', () =>
{
    it('should close an open render pass before recording copyDepthTexture mid-frame', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const source = makeTarget();
        const destination = makeDepthTexture();

        const device = renderer.gpu.device;

        device.pushErrorScope('validation');

        // simulate the documented mid-frame use: a frame is underway and a render
        // pass is open when the copy is requested
        renderer.encoder.renderStart();
        renderer.renderTarget.bind({ target: source, clear: true });

        renderer.renderTarget.copyDepthTexture(
            source, destination,
            { x: 0, y: 0 }, { width: 16, height: 16 }, { x: 0, y: 0 },
        );

        renderer.encoder.postrender();

        const error = await device.popErrorScope();

        expect(error).toBeNull();

        renderer.destroy();
    });
});

describeLocalOnly('GpuRenderTargetAdaptor labels', () =>
{
    it('should plumb the RenderTarget label through to the render pass descriptor', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;

        const target = new RenderTarget({
            colorTextures: [new TextureSource({ width: 16, height: 16 })],
            label: 'shadow-pass',
        });

        renderer.encoder.renderStart();
        renderer.renderTarget.bind({ target, clear: true });

        const gpuRenderTarget = renderer.renderTarget.getGpuRenderTarget(target);

        expect(gpuRenderTarget.descriptor.label).toBe('shadow-pass');

        renderer.encoder.postrender();
        renderer.destroy();
    });
});

describeLocalOnly('GpuRenderTargetAdaptor msaa textures', () =>
{
    it('should not inherit autoGenerateMipmaps from TextureSource.defaultOptions', async () =>
    {
        const originalAutoGenerateMipmaps = TextureSource.defaultOptions.autoGenerateMipmaps;

        TextureSource.defaultOptions.autoGenerateMipmaps = true;

        const renderer = (await getWebGPURenderer()) as WebGPURenderer;

        try
        {
            const target = new RenderTarget({
                colorTextures: [new TextureSource({ width: 16, height: 16, antialias: true })],
            });

            const device = renderer.gpu.device;

            device.pushErrorScope('validation');

            renderer.encoder.renderStart();
            renderer.renderTarget.bind({ target, clear: true });

            // multisampled textures must have exactly 1 mip level
            expect(samplesOf(renderer, target.colorTexture).texture.mipLevelCount).toBe(1);

            renderer.encoder.postrender();

            expect(await device.popErrorScope()).toBeNull();
        }
        finally
        {
            TextureSource.defaultOptions.autoGenerateMipmaps = originalAutoGenerateMipmaps;
            renderer.destroy();
        }
    });
});

describeLocalOnly('GpuRenderTargetAdaptor transient msaa colour', () =>
{
    function makeMsaaTarget(
        options: { transient?: boolean, colors?: number, depthStencil?: boolean, size?: number } = {}
    ): RenderTarget
    {
        const { transient = false, colors = 1, depthStencil = false, size = 16 } = options;

        return new RenderTarget({
            colorTextures: Array.from({ length: colors }, () =>
                new TextureSource({ width: size, height: size, antialias: true, transient })),
            depthStencilTexture: depthStencil
                ? new TextureSource({ width: size, height: size, format: 'depth24plus-stencil8' })
                : undefined,
        });
    }

    /**
     * The colour attachments that have been restored, which are the ones with a back texture.
     * @param gpuRenderTarget - the backend target to check
     */
    function restoredSlots(gpuRenderTarget: GpuRenderTarget): number[]
    {
        return gpuRenderTarget.msaaBackTextures.flatMap((backTexture, i) => (backTexture ? [i] : []));
    }

    it('should clear and discard msaa colour on every pass, restoring it when the pass would load', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const target = makeMsaaTarget();
        const other = makeMsaaTarget();
        const device = renderer.gpu.device;

        device.pushErrorScope('validation');
        renderer.encoder.renderStart();

        renderer.renderTarget.bind({ target, clear: true });

        const gpuRenderTarget = renderer.renderTarget.getGpuRenderTarget(target);
        const first = gpuRenderTarget.descriptor.colorAttachments[0];

        expect(samplesOf(renderer, target.colorTexture).transient).toBe(true);
        expect(first.loadOp).toBe('clear');
        expect(first.storeOp).toBe('discard');
        expect(restoredSlots(gpuRenderTarget)).toEqual([]);

        // leave and come back without clearing: the discarded samples are restored, not loaded
        renderer.renderTarget.bind({ target: other, clear: true });
        renderer.renderTarget.bind({ target, clear: false });

        const reopened = gpuRenderTarget.descriptor.colorAttachments[0];

        expect(reopened.loadOp).toBe('clear');
        expect(reopened.storeOp).toBe('discard');
        expect(restoredSlots(gpuRenderTarget)).toEqual([0]);

        renderer.encoder.postrender();

        expect(await device.popErrorScope()).toBeNull();

        renderer.destroy();
    });

    it('should keep storing msaa depth/stencil unless the colour texture is marked transient', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const kept = makeMsaaTarget({ depthStencil: true });
        const singlePass = makeMsaaTarget({ depthStencil: true, transient: true });

        renderer.encoder.renderStart();

        renderer.renderTarget.bind({ target: kept, clear: true });
        expect(renderer.renderTarget.getGpuRenderTarget(kept).descriptor.depthStencilAttachment.stencilStoreOp)
            .toBe('store');

        renderer.renderTarget.bind({ target: singlePass, clear: true });
        expect(renderer.renderTarget.getGpuRenderTarget(singlePass).descriptor.depthStencilAttachment.stencilStoreOp)
            .toBe('discard');

        renderer.encoder.postrender();
        renderer.destroy();
    });

    it('should restore every colour attachment of a reopened msaa target with depth/stencil', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const target = makeMsaaTarget({ colors: 2, depthStencil: true });
        const other = makeMsaaTarget();
        const device = renderer.gpu.device;

        device.pushErrorScope('validation');
        renderer.encoder.renderStart();

        renderer.renderTarget.bind({ target, clear: true });
        renderer.renderTarget.bind({ target: other, clear: true });
        renderer.renderTarget.bind({ target, clear: false });

        expect(restoredSlots(renderer.renderTarget.getGpuRenderTarget(target))).toEqual([0, 1]);

        renderer.encoder.postrender();

        expect(await device.popErrorScope()).toBeNull();

        renderer.destroy();
    });

    it('should restore targets of different sizes in one frame with their own back textures', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const small = makeMsaaTarget();
        const large = makeMsaaTarget({ size: 64 });
        const other = makeMsaaTarget();
        const device = renderer.gpu.device;

        device.pushErrorScope('validation');
        renderer.encoder.renderStart();

        for (const target of [small, large])
        {
            renderer.renderTarget.bind({ target, clear: true });
            renderer.renderTarget.bind({ target: other, clear: true });
            renderer.renderTarget.bind({ target, clear: false });
        }

        renderer.encoder.postrender();

        expect(await device.popErrorScope()).toBeNull();

        const smallBack = renderer.renderTarget.getGpuRenderTarget(small).msaaBackTextures[0];
        const largeBack = renderer.renderTarget.getGpuRenderTarget(large).msaaBackTextures[0];

        expect([smallBack.pixelWidth, largeBack.pixelWidth]).toEqual([16, 64]);

        renderer.destroy();
    });

    it('should resize and destroy the back texture with its target', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const target = makeMsaaTarget();
        const other = makeMsaaTarget();

        renderer.encoder.renderStart();
        renderer.renderTarget.bind({ target, clear: true });
        renderer.renderTarget.bind({ target: other, clear: true });
        renderer.renderTarget.bind({ target, clear: false });
        renderer.encoder.postrender();

        const gpuRenderTarget = renderer.renderTarget.getGpuRenderTarget(target);
        const backTexture = gpuRenderTarget.msaaBackTextures[0];
        const destroy = jest.spyOn(backTexture, 'destroy');

        // the backend target follows a resize the next time it is bound
        target.resize(32, 32);
        renderer.encoder.renderStart();
        renderer.renderTarget.bind({ target, clear: true });
        renderer.encoder.postrender();

        expect(backTexture.pixelWidth).toBe(32);

        target.destroy();

        expect(destroy).toHaveBeenCalledTimes(1);
        expect(gpuRenderTarget.msaaBackTextures).toEqual([]);

        renderer.destroy();
    });

    it('should restore msaa colour on a depth-only clear outside a frame', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const target = makeMsaaTarget({ depthStencil: true });
        const device = renderer.gpu.device;

        renderer.encoder.renderStart();
        renderer.renderTarget.bind({ target, clear: true });
        renderer.encoder.postrender();

        device.pushErrorScope('validation');

        renderer.renderTarget.clear(target, CLEAR.DEPTH);

        expect(restoredSlots(renderer.renderTarget.getGpuRenderTarget(target))).toEqual([0]);
        expect(await device.popErrorScope()).toBeNull();

        renderer.destroy();
    });

    it('should restore an antialiased canvas when a filter reopens it', async () =>
    {
        const renderer = (await getWebGPURenderer({ antialias: true })) as WebGPURenderer;
        const device = renderer.gpu.device;
        const stage = new Container();
        const filtered = new Graphics().rect(10, 10, 50, 50).fill('red');

        filtered.filters = [new AlphaFilter({ alpha: 0.5 })];
        stage.addChild(new Graphics().rect(0, 0, 100, 100).fill('blue'), filtered);

        device.pushErrorScope('validation');

        renderer.render(stage);

        // the filter's pop-back reopened the canvas, so its colour was restored
        expect(restoredSlots(renderer.renderTarget.getGpuRenderTarget(renderer.renderTarget.rootRenderTarget)))
            .toEqual([0]);
        expect(await device.popErrorScope()).toBeNull();

        renderer.destroy();
    });

    it('should make the canvas samples again after a resize', async () =>
    {
        const renderer = (await getWebGPURenderer({ antialias: true })) as WebGPURenderer;
        const device = renderer.gpu.device;
        const shape = new Graphics().rect(0, 0, 10, 10).fill('red');
        const root = () => renderer.renderTarget.getGpuRenderTarget(renderer.renderTarget.rootRenderTarget);

        device.pushErrorScope('validation');

        renderer.render(shape);

        const before = root().canvasMsaaTextures[0];

        renderer.resize(80, 80);
        renderer.render({ container: shape, clear: false });

        const after = root().canvasMsaaTextures[0];

        expect(await device.popErrorScope()).toBeNull();
        expect(after).not.toBe(before);
        expect(after.texture.width).toBe(80);

        renderer.destroy();
    });

    it('should discard the canvas msaa depth/stencil only when the renderer is created transient', async () =>
    {
        for (const transient of [false, true])
        {
            const renderer = (await getWebGPURenderer({ antialias: true, depth: true, transient })) as WebGPURenderer;

            renderer.render(new Graphics().rect(0, 0, 50, 50).fill('red'));

            const root = renderer.renderTarget.getGpuRenderTarget(renderer.renderTarget.rootRenderTarget);

            expect(renderer.view.texture.source.transient).toBe(transient);
            expect(root.descriptor.depthStencilAttachment.depthStoreOp).toBe(transient ? 'discard' : 'store');

            renderer.destroy();
        }
    });

    it('should store and load msaa colour on a GPU that is not tile-based', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const device = renderer.gpu.device;

        // as on Intel/NVIDIA/AMD, where loading MSAA from video memory beats restoring it
        renderer.device.extensions.tileBased = false;

        const target = makeMsaaTarget();
        const other = makeMsaaTarget();

        device.pushErrorScope('validation');
        renderer.encoder.renderStart();

        renderer.renderTarget.bind({ target, clear: true });

        const gpuRenderTarget = renderer.renderTarget.getGpuRenderTarget(target);

        expect(samplesOf(renderer, target.colorTexture).transient).toBe(false);
        expect(gpuRenderTarget.descriptor.colorAttachments[0].storeOp).toBe('store');

        renderer.renderTarget.bind({ target: other, clear: true });
        renderer.renderTarget.bind({ target, clear: false });

        expect(gpuRenderTarget.descriptor.colorAttachments[0].loadOp).toBe('load');
        expect(restoredSlots(gpuRenderTarget)).toEqual([]);

        renderer.encoder.postrender();

        expect(await device.popErrorScope()).toBeNull();

        renderer.destroy();
    });

    it('should discard and restore msaa colour on a GPU that is not tile-based when marked transient', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;

        renderer.device.extensions.tileBased = false;

        const target = makeMsaaTarget({ transient: true });
        const other = makeMsaaTarget();

        renderer.encoder.renderStart();

        renderer.renderTarget.bind({ target, clear: true });
        renderer.renderTarget.bind({ target: other, clear: true });
        renderer.renderTarget.bind({ target, clear: false });

        const gpuRenderTarget = renderer.renderTarget.getGpuRenderTarget(target);

        expect(gpuRenderTarget.descriptor.colorAttachments[0].storeOp).toBe('discard');
        expect(restoredSlots(gpuRenderTarget)).toEqual([0]);

        renderer.encoder.postrender();
        renderer.destroy();
    });

    it('should clear instead of restoring the first pass of a new canvas frame', async () =>
    {
        const renderer = (await getWebGPURenderer({ antialias: true })) as WebGPURenderer;
        const device = renderer.gpu.device;
        const copy = jest.spyOn(GpuMsaaRestore.prototype, 'copy');
        const shape = new Graphics().rect(0, 0, 10, 10).fill('red');
        const root = () => renderer.renderTarget.getGpuRenderTarget(renderer.renderTarget.rootRenderTarget);

        device.pushErrorScope('validation');

        // the canvas texture is new and empty, so there is nothing to restore
        renderer.render({ container: shape, clear: false });

        expect(copy).not.toHaveBeenCalled();
        expect(root().descriptor.colorAttachments[0].clearValue).toEqual([0, 0, 0, 0]);

        // the same frame: keeps what was just drawn
        renderer.render({ container: shape, clear: false });

        expect(copy).toHaveBeenCalledTimes(1);

        // the next frame hands out a new texture
        await new Promise((resolve) => requestAnimationFrame(resolve));
        renderer.render({ container: shape, clear: false });

        expect(copy).toHaveBeenCalledTimes(1);
        expect(await device.popErrorScope()).toBeNull();

        copy.mockRestore();
        renderer.destroy();
    });

    it('should let the GC free an idle back texture and re-create it on the next restore', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const device = renderer.gpu.device;
        const target = makeMsaaTarget();
        const other = makeMsaaTarget();
        const reopen = () =>
        {
            renderer.encoder.renderStart();
            renderer.renderTarget.bind({ target, clear: true });
            renderer.renderTarget.bind({ target: other, clear: true });
            renderer.renderTarget.bind({ target, clear: false });
            renderer.encoder.postrender();
        };

        reopen();

        const backTexture = renderer.renderTarget.getGpuRenderTarget(target).msaaBackTextures[0];
        const before = backTexture._gpuData[renderer.uid];

        expect(before).toBeTruthy();

        // unused for longer than the GC allows
        backTexture._gcLastUsed = performance.now() - renderer.gc.maxUnusedTime - 1;
        renderer.gc.run();

        expect(backTexture._gpuData[renderer.uid]).toBeFalsy();

        device.pushErrorScope('validation');
        reopen();

        expect(await device.popErrorScope()).toBeNull();
        expect(backTexture._gpuData[renderer.uid]).toBeTruthy();
        expect(backTexture._gpuData[renderer.uid]).not.toBe(before);

        renderer.destroy();
    });

    it('should set up a depth/stencil texture added after the target was built', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const device = renderer.gpu.device;
        const target = makeMsaaTarget({ transient: true });

        // the backend target is built without depth/stencil
        renderer.encoder.renderStart();
        renderer.renderTarget.bind({ target, clear: true });
        renderer.encoder.postrender();

        // as pixi3d does, straight on the render target
        target.ensureDepthStencilTexture();

        const depthStencil = target.depthStencilAttachment.texture;
        const createTexture = jest.spyOn(device, 'createTexture');

        device.pushErrorScope('validation');
        renderer.encoder.renderStart();
        renderer.renderTarget.bind({ target, clear: true });
        renderer.encoder.postrender();

        expect(await device.popErrorScope()).toBeNull();
        expect(depthStencil.sampleCount).toBe(4);
        expect(depthStencil.transient).toBe(true);

        const descriptor = createTexture.mock.calls.find(([d]) => d.format === depthStencil.format)[0];

        expect(descriptor.sampleCount).toBe(4);

        if (renderer.device.extensions.transientAttachment)
        {
            expect(descriptor.usage & (GPUTextureUsage as { TRANSIENT_ATTACHMENT?: number }).TRANSIENT_ATTACHMENT)
                .toBeTruthy();
        }

        renderer.destroy();
    });
});

describeLocalOnly('GpuRenderTargetAdaptor clear values', () =>
{
    it('clears an attachment to its own clearValue, and the rest to the bind\'s colour, then the default', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const target = new RenderTarget({
            colorTextures: [new TextureSource({ width: 16, height: 16 }), new TextureSource({ width: 16, height: 16 })],
        });

        target.colorAttachments[1].clearValue = [1, 0, 0, 1];

        const attachments = () => renderer.renderTarget.getGpuRenderTarget(target).descriptor.colorAttachments;

        renderer.render({ target, container: new Container(), clear: true, clearColor: [0, 0, 1, 1] });

        expect(attachments()[0].clearValue).toEqual([0, 0, 1, 1]);
        expect(attachments()[1].clearValue).toEqual([1, 0, 0, 1]);

        renderer.render({ target, container: new Container(), clear: true });

        expect(attachments()[0].clearValue).toEqual([0, 0, 0, 0]);
        expect(attachments()[1].clearValue).toEqual([1, 0, 0, 1]);

        renderer.destroy();
    });

    it('the bind decides whether anything clears, and loadOp: load opts an attachment out, on clear() too', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const target = new RenderTarget({
            colorTextures: [new TextureSource({ width: 16, height: 16 }), new TextureSource({ width: 16, height: 16 })],
        });
        const gpuRenderTarget = renderer.renderTarget.getGpuRenderTarget(target);
        const loadOps = () => Array.from(gpuRenderTarget.descriptor.colorAttachments, (attachment) => attachment.loadOp);

        renderer.encoder.renderStart();

        // the bind clears, attachment 1 opts out
        target.colorAttachments[1].loadOp = 'load';
        renderer.renderTarget.bind({ target, clear: true });

        expect(loadOps()).toEqual(['clear', 'load']);

        // the bind doesn't clear: nothing clears, whatever an attachment says, and the open pass is reused
        const descriptor = gpuRenderTarget.descriptor;

        target.colorAttachments[0].loadOp = 'clear';
        target.colorAttachments[1].loadOp = 'clear';
        renderer.renderTarget.bind({ target, clear: false });

        expect(gpuRenderTarget.descriptor).toBe(descriptor);

        // an explicit clear follows the same rule: attachment 1 still opts out
        target.colorAttachments[1].loadOp = 'load';
        renderer.renderTarget.clear(target, CLEAR.COLOR);

        expect(loadOps()).toEqual(['clear', 'load']);

        renderer.encoder.postrender();
        renderer.destroy();
    });

    it('a filter handing back to a target with loadOp: clear attachments keeps what was drawn', async () =>
    {
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const color = new TextureSource({ width: 16, height: 16, resolution: 1 });
        const target = new RenderTarget({
            colorAttachments: [{ texture: color, loadOp: 'clear', clearValue: [0, 0, 0, 1] }],
        });

        // the left half drawn first; the right half through a filter, which pops back to `target` with clear: false
        const scene = new Container();
        const filtered = new Graphics().rect(8, 0, 8, 16).fill(0xffffff);

        filtered.filters = [new AlphaFilter()];
        scene.addChild(new Graphics().rect(0, 0, 8, 16).fill(0xffffff), filtered);

        renderer.render({ target, container: scene, clear: true });

        const { pixels } = renderer.extract.pixels(new Texture({ source: color }));
        const at = (x: number, y: number) => Array.from(pixels.slice(((y * 16) + x) * 4, (((y * 16) + x) * 4) + 4));

        expect(at(4, 8)).toEqual([255, 255, 255, 255]);
        expect(at(12, 8)).toEqual([255, 255, 255, 255]);

        // and a plain rebind that doesn't clear keeps it too
        renderer.render({ target, container: new Container(), clear: false });

        const { pixels: after } = renderer.extract.pixels(new Texture({ source: color }));

        expect(Array.from(after.slice(((8 * 16) + 4) * 4, (((8 * 16) + 4) * 4) + 4))).toEqual([255, 255, 255, 255]);

        renderer.destroy();
    });
});

describeLocalOnly('GpuRenderTargetAdaptor canvas texture views', () =>
{
    it.each([false, true])('reuses canvas views until the texture changes (MSAA: %s)', async (antialias) =>
    {
        const renderer = await getWebGPURenderer({ antialias });
        const { device } = renderer.gpu;
        const shape = new Graphics().rect(0, 0, 10, 10).fill('red');

        try
        {
            device.pushErrorScope('validation');
            renderer.render(shape);

            const root = renderer.renderTarget.rootRenderTarget;
            const gpuTarget = renderer.renderTarget.getGpuRenderTarget(root);
            const attachmentView = () =>
            {
                const attachment = gpuTarget.descriptor.colorAttachments[0];

                return antialias ? attachment.resolveTarget : attachment.view;
            };
            const texture = gpuTarget.canvasTextures[0];
            const defaultView = attachmentView();

            renderer.render(shape);
            expect(gpuTarget.canvasTextures[0]).toBe(texture);
            expect(attachmentView()).toBe(defaultView);

            // An explicit descriptor must bypass the cached default view.
            root.colorAttachments[0].viewDescriptor = { label: 'explicit canvas view' };
            renderer.render(shape);
            expect(attachmentView().label).toBe('explicit canvas view');
            expect(attachmentView()).not.toBe(defaultView);
            delete root.colorAttachments[0].viewDescriptor;

            renderer.resize(80, 80);
            renderer.render(shape);
            expect(gpuTarget.canvasTextures[0]).not.toBe(texture);
            expect(attachmentView()).not.toBe(defaultView);
            expect(await device.popErrorScope()).toBeNull();
        }
        finally
        {
            shape.destroy();
            renderer.destroy();
        }
    });
});

describeLocalOnly('GpuRenderTargetAdaptor canvas format', () =>
{
    it('should take the fallback canvas format from DOMAdapter when there is no global navigator', async () =>
    {
        // the event system reads the global navigator on init and destroy, so it must exist around both
        const renderer = (await getWebGPURenderer()) as WebGPURenderer;
        const adapterNavigator = DOMAdapter.get().getNavigator();
        const getNavigator = jest.spyOn(DOMAdapter.get(), 'getNavigator').mockReturnValue(adapterNavigator);
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
        const source = new CanvasSource({ width: 1, height: 1, format: 'rgba32float' });

        Reflect.deleteProperty(globalThis, 'navigator');

        try
        {
            expect('navigator' in globalThis).toBe(false);

            renderer.renderTarget.getGpuRenderTarget(new RenderTarget({ colorTextures: [source] }));

            expect(source._gpuContext.getCurrentTexture().format).toBe(adapterNavigator.gpu.getPreferredCanvasFormat());
        }
        finally
        {
            Object.defineProperty(globalThis, 'navigator', descriptor);
            getNavigator.mockRestore();
            warn.mockRestore();
            renderer.destroy();
        }
    });
});
