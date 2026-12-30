import '~/scene/graphics/init';
import '~/scene/sprite-tiling/init';
import '~/scene/text/init';
import { canvasUtils } from '../utils/canvasUtils';
import { Rectangle } from '~/maths';
import { BufferImageSource, CanvasRenderer, CanvasSource, RenderTexture, Texture } from '~/rendering';
import { Container, Graphics, Sprite, Text, TilingSprite } from '~/scene';

type Rgba = [number, number, number, number];

const SIZE = 16;
const RED = 0xff0000;

// the same white and grey, untinted and tinted red
const WHITE_PIXEL: Rgba = [255, 255, 255, 255];
const GREY_PIXEL: Rgba = [128, 128, 128, 255];
const RED_PIXEL: Rgba = [255, 0, 0, 255];
const DARK_RED_PIXEL: Rgba = [128, 0, 0, 255];

function makePaintedTexture(width = SIZE)
{
    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = SIZE;

    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    const paint = (color: string, x = 0) =>
    {
        context.fillStyle = color;
        context.fillRect(x, 0, SIZE, SIZE);
    };

    paint('#ffffff');

    return { source: new CanvasSource({ resource: canvas }), paint };
}

function tinted<T extends Container>(container: T): T
{
    container.tint = RED;

    return container;
}

describe('Canvas renderer texture updates', () =>
{
    let renderer: CanvasRenderer;
    let stage: Container;

    beforeEach(async () =>
    {
        renderer = new CanvasRenderer();
        stage = new Container();

        await renderer.init({ width: SIZE, height: SIZE, backgroundAlpha: 0 });
    });

    afterEach(() =>
    {
        stage.destroy({ children: true });
        renderer.destroy();
    });

    function renderPixel(): Rgba
    {
        renderer.render(stage);

        const context = renderer.canvas.getContext('2d') as CanvasRenderingContext2D;

        return Array.from(context.getImageData(4, 4, 1, 1).data) as Rgba;
    }

    it('should show the new pixels of an updated source on a tinted sprite', () =>
    {
        const { source, paint } = makePaintedTexture();

        stage.addChild(tinted(new Sprite(new Texture({ source }))));
        expect(renderPixel()).toEqual(RED_PIXEL);

        paint('#808080');
        source.update();

        expect(renderPixel()).toEqual(DARK_RED_PIXEL);
    });

    it('should show the new pixels of an updated buffer source', () =>
    {
        const resource = new Uint8Array(SIZE * SIZE * 4).fill(255);
        const source = new BufferImageSource({ resource, width: SIZE, height: SIZE });

        stage.addChild(new Sprite(new Texture({ source })));
        expect(renderPixel()).toEqual(WHITE_PIXEL);

        for (let i = 0; i < resource.length; i += 4) resource.set(GREY_PIXEL, i);
        source.update();

        expect(renderPixel()).toEqual(GREY_PIXEL);
    });

    it('should show the new pixels of a resized buffer source', () =>
    {
        const source = new BufferImageSource({
            resource: new Uint8Array(SIZE * SIZE * 4).fill(255),
            width: SIZE,
            height: SIZE,
        });

        stage.addChild(new Sprite(new Texture({ source })));
        expect(renderPixel()).toEqual(WHITE_PIXEL);

        source.resource = new Uint8Array(SIZE / 2 * SIZE / 2 * 4).fill(128);
        source.resize(SIZE / 2, SIZE / 2);

        expect(renderPixel()).toEqual([128, 128, 128, 128]);
    });

    it('should show the new pixels of an updated source on a tiling sprite', () =>
    {
        const { source, paint } = makePaintedTexture();

        stage.addChild(new TilingSprite({ texture: new Texture({ source }), width: SIZE, height: SIZE }));
        expect(renderPixel()).toEqual(WHITE_PIXEL);

        paint('#808080');
        source.update();

        expect(renderPixel()).toEqual(GREY_PIXEL);
    });

    it('should show the new pixels of an updated source on graphics filled with it', () =>
    {
        const { source, paint } = makePaintedTexture();

        stage.addChild(new Graphics().rect(0, 0, SIZE, SIZE).fill({ texture: new Texture({ source }), color: RED }));
        expect(renderPixel()).toEqual(RED_PIXEL);

        paint('#808080');
        source.update();

        expect(renderPixel()).toEqual(DARK_RED_PIXEL);
    });

    it('should show the new frame of a tinted texture', () =>
    {
        const { source, paint } = makePaintedTexture(SIZE * 2);
        const texture = new Texture({ source, frame: new Rectangle(0, 0, SIZE, SIZE), dynamic: true });

        paint('#808080', SIZE);
        stage.addChild(tinted(new Sprite(texture)));
        expect(renderPixel()).toEqual(RED_PIXEL);

        texture.frame.x = SIZE;
        texture.update();

        expect(renderPixel()).toEqual(DARK_RED_PIXEL);
    });

    it('should show what was last rendered to a tinted render texture', () =>
    {
        const target = RenderTexture.create({ width: SIZE, height: SIZE });
        const content = new Graphics().rect(0, 0, SIZE, SIZE).fill('#ffffff');

        renderer.render({ container: content, target });
        stage.addChild(tinted(new Sprite(target)));
        expect(renderPixel()).toEqual(RED_PIXEL);

        content.clear().rect(0, 0, SIZE, SIZE).fill('#808080');
        renderer.render({ container: content, target, clear: false });
        expect(renderPixel()).toEqual(DARK_RED_PIXEL);

        renderer.clear({ target, clearColor: [0, 0, 0, 0] });
        expect(renderPixel()).toEqual([0, 0, 0, 0]);
    });

    it('should show the new content of a tinted container cached as a texture', () =>
    {
        const content = new Graphics().rect(0, 0, SIZE, SIZE).fill('#ffffff');
        const cached = tinted(new Container({ children: [content] }));

        cached.cacheAsTexture(true);
        stage.addChild(cached);
        expect(renderPixel()).toEqual(RED_PIXEL);

        content.clear().rect(0, 0, SIZE, SIZE).fill('#808080');
        cached.updateCacheTexture();

        expect(renderPixel()).toEqual(DARK_RED_PIXEL);
    });

    it('should show the new text of a tinted text when it reuses the same texture', () =>
    {
        const text = tinted(new Text({ text: '1', style: { fontSize: 12, fill: '#ffffff' } }));
        const getImage = () =>
        {
            renderer.render(stage);

            return renderer.canvas.toDataURL();
        };

        stage.addChild(text);
        const image = getImage();
        const texture = text._gpuData[renderer.uid].texture;

        text.text = '2';

        expect(getImage()).not.toBe(image);
        expect(text._gpuData[renderer.uid].texture).toBe(texture);
    });

    it('should only tint again when the pixels changed', () =>
    {
        const { source } = makePaintedTexture();
        const { tintMethod } = canvasUtils;
        const tint = jest.fn(tintMethod);

        canvasUtils.tintMethod = tint;

        try
        {
            stage.addChild(tinted(new Sprite(new Texture({ source }))));
            renderPixel();
            renderPixel();
            expect(tint).toHaveBeenCalledTimes(1);

            source.update();
            renderPixel();
            renderPixel();
            expect(tint).toHaveBeenCalledTimes(2);
        }
        finally
        {
            canvasUtils.tintMethod = tintMethod;
        }
    });
});
