import { CanvasSource } from '../sources/CanvasSource';
import { TextureSource } from '../sources/TextureSource';
import { Texture } from '../Texture';
import { getWebGLRenderer } from '@test-utils';
import { DOMAdapter } from '~/environment';
import { Container, Graphics } from '~/scene';

describe('getCanvasTexture', () =>
{
    it('should create with default resolution', () =>
    {
        const canvas = DOMAdapter.get().createCanvas(2, 3);
        const texture = new Texture(new CanvasSource({ resource: canvas }));

        expect(texture.source.resource).toEqual(canvas);
        expect(texture.width).toEqual(2);
        expect(texture.height).toEqual(3);
        expect(texture.source.resolution).toEqual(TextureSource.defaultOptions.resolution);
        expect(texture.source.pixelWidth).toEqual(2 * TextureSource.defaultOptions.resolution);
        expect(texture.source.pixelHeight).toEqual(3 * TextureSource.defaultOptions.resolution);
    });

    it('should destroy source if option given', () =>
    {
        const canvas = DOMAdapter.get().createCanvas(2, 3);
        const texture = new Texture(new CanvasSource({ resource: canvas }));

        texture.destroy(true);

        expect(texture.source).toBe(null);
    });

    it('should create with custom resolution', () =>
    {
        const canvas = DOMAdapter.get().createCanvas(2, 3);
        const texture = new Texture(new CanvasSource({ resource: canvas, width: 200, height: 100, resolution: 2 }));

        expect(texture.width).toEqual(200);
        expect(texture.height).toEqual(100);
        expect(texture.source.resolution).toEqual(2);
        expect(texture.source.resource.width).toEqual(400);
        expect(texture.source.resource.height).toEqual(200);

        texture.destroy();
    });

    it('should manually set width and height', () =>
    {
        const canvas = DOMAdapter.get().createCanvas(2, 3);
        const texture = new Texture(new CanvasSource({ resource: canvas }));
        const spy = jest.fn();

        texture.source.on('resize', spy);
        texture.source.resize(4, 6);

        expect(spy).toHaveBeenCalled();
        expect(texture.source.resource.width).toEqual(4);
        expect(texture.source.resource.height).toEqual(6);

        texture.destroy();
    });
});

describe('CanvasSource.test', () =>
{
    // an iframe has its own globals, just like a popup window
    let iframe: HTMLIFrameElement;
    let otherWindow: Window & typeof globalThis;

    beforeEach(() =>
    {
        iframe = document.createElement('iframe');
        document.body.appendChild(iframe);
        otherWindow = iframe.contentWindow as Window & typeof globalThis;
    });

    afterEach(() =>
    {
        iframe.remove();
    });

    it('should accept canvases from the current window', () =>
    {
        expect(CanvasSource.test(document.createElement('canvas'))).toBe(true);
        expect(CanvasSource.test(new OffscreenCanvas(1, 1))).toBe(true);
    });

    it('should accept canvases from another window', () =>
    {
        const canvas = otherWindow.document.createElement('canvas');
        const offscreenCanvas = new otherWindow.OffscreenCanvas(1, 1);

        expect(canvas instanceof HTMLCanvasElement).toBe(false);
        expect(offscreenCanvas instanceof OffscreenCanvas).toBe(false);

        expect(CanvasSource.test(canvas)).toBe(true);
        expect(CanvasSource.test(offscreenCanvas)).toBe(true);
    });

    it('should reject anything that is not a canvas', () =>
    {
        [
            null,
            undefined,
            {},
            'canvas',
            Texture.EMPTY,
            Texture.EMPTY.source,
            document.createElement('img'),
            otherWindow.document.createElement('img'),
            otherWindow.document.createElement('video'),
        ].forEach((resource) => expect(CanvasSource.test(resource)).toBe(false));
    });

    it('should render to a canvas from another window with multiView', async () =>
    {
        const renderer = await getWebGLRenderer({ multiView: true });
        const canvas = otherWindow.document.createElement('canvas');

        canvas.width = 10;
        canvas.height = 10;

        const container = new Container();

        container.addChild(new Graphics().rect(0, 0, 10, 10).fill(0xff0000));
        renderer.render({ container, target: canvas });

        const pixel = canvas.getContext('2d').getImageData(5, 5, 1, 1).data;

        expect(Array.from(pixel)).toEqual([255, 0, 0, 255]);

        container.destroy({ children: true });
        renderer.destroy();
    });
});
