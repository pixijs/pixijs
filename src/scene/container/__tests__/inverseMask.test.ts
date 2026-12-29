import '~/environment-browser/browserAll';
import { getWebGLRenderer } from '@test-utils';
import { Application } from '~/app';
import { CullerPlugin } from '~/culling';
import { extensions } from '~/extensions';
import { AlphaFilter } from '~/filters';
import { Rectangle } from '~/maths';
import { AlphaMask, CanvasRenderer, RenderTexture, Texture } from '~/rendering';
import { Container, Graphics, Sprite } from '~/scene';

import type { Renderer, WebGLRenderer } from '~/rendering';

const createMask = () => new Graphics().rect(8, 8, 16, 16).fill('white');
const createContent = () => new Graphics({ eventMode: 'static', label: 'content' }).rect(0, 0, 32, 32).fill('red');

function hits(renderer: Renderer, stage: Container)
{
    renderer.render(stage);
    const boundary = renderer.events.rootBoundary;

    boundary.rootTarget = stage;

    return [boundary.hitTest(4, 4)?.label, boundary.hitTest(16, 16)?.label, boundary.hitTest(36, 36)?.label];
}

describe('inverse masks', () =>
{
    let renderer: WebGLRenderer;

    beforeAll(async () =>
    {
        renderer = await getWebGLRenderer({ width: 64, height: 64 });
    });

    afterAll(() => renderer?.destroy());

    it('updates cached parent bounds when attaching and clearing an inverse mask', () =>
    {
        const parent = new Container();

        renderer.render(parent);
        const content = parent.addChild(createContent());
        const mask = content.addChild(createMask());

        content.mask = mask;
        expect(parent.width).toBe(16);
        content.mask = null;
        content.setMask({ inverse: true });
        content.mask = mask;
        expect(content.getBounds().width).toBe(32);
        expect(parent.width).toBe(32);

        content.setMask({ inverse: false });
        expect(parent.width).toBe(16);
        content.setMask({ inverse: true });
        const effect = content._maskEffect;

        content.setMask({ mask: null });
        expect(effect.inverse).toBe(false);
        content.setMask({ inverse: false, mask });
        expect(content._maskEffect).toBe(effect);
        expect(parent.width).toBe(16);
        parent.destroy({ children: true });
    });

    it('invalidates cached bounds when an inverse effect is replaced by a forward-only effect', () =>
    {
        const parent = new Container();

        renderer.render(parent);
        const content = parent.addChild(createContent());

        content.setMask({ mask: content.addChild(createMask()), inverse: true });
        expect(parent.width).toBe(32);

        const mask = content.addChild(createMask());
        const effect = {
            mask,
            pipe: 'customMask',
            priority: 0,
            addLocalBounds(bounds: ReturnType<Container['getLocalBounds']>)
            {
                bounds.set(8, 8, 24, 24);
            },
            destroy() { /* empty */ },
        };

        mask.measurable = false;
        // Prime the cache after adding the replacement child so only the mask assignment can invalidate it.
        expect(parent.width).toBe(32);
        content.mask = effect as unknown as Container;
        expect(parent.width).toBe(16);
        parent.destroy({ children: true });
    });

    it('uses forward hits and bounds on Canvas after a renderer-agnostic bounds query', async () =>
    {
        const renderer = new CanvasRenderer();

        await renderer.init({ width: 32, height: 32 });
        const stage = new Container();
        const content = stage.addChild(createContent());

        content.setMask({ mask: content.addChild(createMask()), inverse: true });
        expect(content.getLocalBounds().width).toBe(16);

        const generated = renderer.generateTexture(content);

        expect(generated.width).toBe(16);
        generated.destroy(true);
        expect(hits(renderer, stage)).toEqual([undefined, 'content', undefined]);
        expect(content.getLocalBounds().width).toBe(16);
        expect(content.getBounds().width).toBe(16);
        expect(content.getFastGlobalBounds().width).toBe(16);

        stage.destroy({ children: true });
        renderer.destroy();
    });

    describe('WebGL', () =>
    {
        it('retains the forward result in the uncertainty band at a tessellated edge', () =>
        {
            const stage = new Container();
            const content = stage.addChild(new Graphics({ eventMode: 'static', label: 'content' }))
                .rect(0, 0, 64, 64).fill('red');
            const mask = new Graphics().circle(32, 32, 20).fill('white');

            content.setMask({ mask: content.addChild(mask), inverse: true });
            renderer.render(stage);
            const boundary = renderer.events.rootBoundary;

            boundary.rootTarget = stage;
            expect(boundary.hitTest(24.5, 13.5)?.label).toBe('content');
            expect(boundary.hitTest(4, 4)?.label).toBe('content');
            expect(boundary.hitTest(32, 32)).toBeNull();
            stage.destroy({ children: true });
        });

        it('inverts only the rendered Graphics geometry and rejects hits outside the content', () =>
        {
            const stage = new Container();
            const content = stage.addChild(createContent());
            const mask = new Graphics();
            const child = mask.addChild(createMask());

            content.setMask({ mask: content.addChild(mask), inverse: true });
            expect(hits(renderer, stage)).toEqual(['content', undefined, undefined]);

            child.visible = false;
            expect(hits(renderer, stage)).toEqual(['content', 'content', undefined]);
            child.visible = true;
            child.includeInBuild = false;
            expect(hits(renderer, stage)).toEqual(['content', 'content', undefined]);
            stage.destroy({ children: true });
        });

        it('preserves forward hit testing for custom hit areas, texture instructions, and alpha masks', () =>
        {
            const stage = new Container();
            const content = stage.addChild(createContent());
            const graphics = content.addChild(createMask());

            graphics.hitArea = new Rectangle(0, 0, 0, 0);
            content.setMask({ mask: graphics, inverse: true });
            expect(hits(renderer, stage)).toEqual(['content', 'content', undefined]);

            const textured = content.addChild(new Graphics().texture(Texture.WHITE, 'white', 8, 8, 16, 16));

            content.mask = textured;
            expect(hits(renderer, stage)).toEqual([undefined, undefined, undefined]);

            const canvas = document.createElement('canvas');

            canvas.width = 32;
            canvas.height = 32;
            const context = canvas.getContext('2d');

            context.fillRect(8, 8, 16, 16);
            const texture = Texture.from(canvas);
            const sprite = content.addChild(new Sprite(texture));

            content.setMask({ mask: sprite, channel: 'alpha' });
            expect(hits(renderer, stage)).toEqual(['content', 'content', undefined]);

            content.setMask({ inverse: undefined });
            expect(hits(renderer, stage)).toEqual(['content', 'content', undefined]);
            expect((content._maskEffect as AlphaMask).inverse).toBe(false);

            stage.destroy({ children: true });
            texture.destroy(true);
        });

        it.each([
            ['stencil', () => createMask()],
            ['sprite', () => new Sprite({ texture: Texture.WHITE, x: 8, y: 8, width: 16, height: 16 })],
            ['render-to-texture alpha', () => new AlphaMask({ mask: createMask() }) as unknown as Container],
        ])('preserves inverse %s pixels through filters and caching', (_kind, create) =>
        {
            const stage = new Container();
            const content = stage.addChild(createContent());
            const mask = create();

            content.setMask({ mask: mask instanceof Container ? content.addChild(mask) : mask, inverse: true });
            const target = RenderTexture.create({ width: 32, height: 32 });
            const read = () =>
            {
                renderer.render({ container: stage, target, clear: true });

                return renderer.extract.pixels(target).pixels;
            };
            const plain = read();

            expect(plain[3]).toBe(255);
            const hole = (16 * 32) + 16;

            expect(plain[(hole * 4) + 3]).toBe(0);
            const filter = new AlphaFilter({ alpha: 1 });

            content.filters = [filter];
            expect(read().every((value, i) => value === plain[i])).toBe(true);
            content.filters = null;
            content.cacheAsTexture(true);
            expect(read().every((value, i) => value === plain[i])).toBe(true);

            stage.destroy({ children: true });
            filter.destroy();
            target.destroy(true);
        });
    });
});

describe.each(['canvas', 'webgl'] as const)('inverse mask bounds on %s', (preference) =>
{
    const canvas = preference === 'canvas';
    const app = new Application();

    beforeAll(async () =>
    {
        extensions.add(CullerPlugin);
        await app.init({
            preference, width: 100, height: 100, autoStart: false, backgroundAlpha: 0,
            preserveDrawingBuffer: true, antialias: false, culler: { updateTransform: true },
        });
    });

    afterAll(() =>
    {
        app.destroy();
        extensions.remove(CullerPlugin);
    });

    afterEach(() =>
    {
        app.stage.removeChildren().forEach((child) => child.destroy({ children: true }));
    });

    function pixels()
    {
        const data = canvas
            ? app.canvas.getContext('2d').getImageData(0, 0, 100, 100).data
            : new Uint8Array(100 * 100 * 4);

        if (!canvas)
        {
            const gl = (app.renderer as WebGLRenderer).gl;

            gl.readPixels(0, 0, 100, 100, gl.RGBA, gl.UNSIGNED_BYTE, data);
        }

        return data.filter((value, index) => index % 4 === 3 && value > 0).length;
    }

    it('keeps a visible inverse Sprite mask target when the mask is offscreen', () =>
    {
        const content = app.stage.addChild(new Graphics({ cullable: true })).rect(0, 0, 400, 100).fill('red');
        const mask = content.addChild(new Sprite({ texture: Texture.WHITE, x: 20, y: 20, width: 40, height: 40 }));

        content.setMask({ mask, inverse: true });
        app.render();
        content.x = -100;
        app.render();
        expect([content.culled, pixels(), content.getBounds().width, content.getFastGlobalBounds().width])
            .toEqual([false, 10000, 400, 400]);
        expect(content.getLocalBounds().width).toBe(canvas ? 40 : 400);
        app.stage.removeChild(content);
        expect(content.getBounds().width).toBe(400);
        content.destroy({ children: true });
    });

    it('measures an inverse Graphics mask before the first frame and after removal', () =>
    {
        const content = new Container();
        const mask = content.addChild(new Graphics().rect(0, 0, 20, 20).fill('white'));

        content.addChild(new Graphics().rect(0, 0, 40, 40).fill('red'));
        content.setMask({ mask, inverse: true });
        expect([content.getBounds().width, content.getLocalBounds().width]).toEqual([20, 20]);
        content.width = 80;
        expect(content.scale.x).toBe(4);
        app.stage.addChild(content);
        app.render();
        expect([content.width, content.getBounds().width, content.getLocalBounds().width, pixels()])
            .toEqual(canvas ? [80, 80, 20, 1600] : [160, 160, 40, 2400]);
        app.stage.removeChild(content);
        expect([content.width, content.getBounds().width, content.getLocalBounds().width]).toEqual([80, 80, 20]);
        content.destroy({ children: true });
    });

    it('uses the renderer for texture generation and nested groups, including after reuse', () =>
    {
        const parent = new Container({ isRenderGroup: true });
        const content = parent.addChild(createContent());

        content.setMask({ mask: content.addChild(createMask()), inverse: true });
        expect(parent.getLocalBounds().width).toBe(16);
        const generated = app.renderer.generateTexture(parent);

        expect(generated.width).toBe(canvas ? 16 : 32);
        generated.destroy(true);
        app.stage.addChild(parent);
        app.render();
        expect(content.getBounds().width).toBe(canvas ? 16 : 32);
        expect(parent.getLocalBounds().width).toBe(canvas ? 16 : 32);
        const group = parent.renderGroup;

        parent.disableRenderGroup();
        app.stage.removeChild(parent);
        parent.enableRenderGroup();
        expect(parent.renderGroup).toBe(group);
        expect(parent.getLocalBounds().width).toBe(16);
        parent.destroy({ children: true });
    });

    it('keeps full inverse alpha bounds when the mask is rendered to a texture', () =>
    {
        const content = app.stage.addChild(createContent());
        const mask = new AlphaMask({ mask: content.addChild(createMask()) });

        content.setMask({ mask: mask as unknown as Container, inverse: true });
        app.render();
        expect([content.getBounds().width, content.getFastGlobalBounds().width]).toEqual([32, 32]);
        content.setMask({ mask: null });
        expect(mask.inverse).toBe(false);
    });

    it('culls only when the visible region is outside the view', () =>
    {
        const content = app.stage.addChild(createContent());

        content.cullable = true;
        content.setMask({ mask: content.addChild(createMask()), inverse: true });
        app.render();
        content.x = -24;
        app.render();
        expect([content.culled, pixels()]).toEqual(canvas ? [true, 0] : [false, 256]);
        content.x = -32;
        app.render();
        expect([content.culled, pixels()]).toEqual([true, 0]);
        content.x = 0;
        content.setMask({ inverse: false });
        app.render();
        expect([content.culled, pixels(), content.getBounds().width, content.getLocalBounds().width])
            .toEqual([false, 256, 16, 16]);
    });
});
