import { DOMContainer } from '../DOMContainer';
import '../init';
import { getWebGLRenderer } from '@test-utils';
import { RenderTexture } from '~/rendering';
import { Container, Sprite } from '~/scene';

async function setup()
{
    const renderer = await getWebGLRenderer({ width: 128, height: 128 });
    const canvas = renderer.canvas as HTMLCanvasElement;
    const world = new Container();
    const input = document.createElement('input');

    document.body.appendChild(canvas);
    world.addChild(new DOMContainer({ element: input }));

    return { renderer, canvas, world, input, overlay: renderer.renderPipes.dom['_domElement'] as HTMLDivElement };
}

describe('DOMPipe custom render loops on one canvas', () =>
{
    it('keeps an element when a second pass renders a container without it', async () =>
    {
        const { renderer, canvas, world, input, overlay } = await setup();
        const hud = new Container();

        renderer.render({ container: world });
        renderer.render({ container: hud, clear: false });
        input.focus();

        const mutations = new MutationObserver(() => null);

        mutations.observe(document.body, { childList: true, subtree: true });

        renderer.render({ container: world });
        renderer.render({ container: hud, clear: false });

        expect(input.parentNode).toBe(overlay);
        expect(mutations.takeRecords()).toHaveLength(0);
        expect(document.activeElement).toBe(input);

        mutations.disconnect();
        renderer.destroy();
        canvas.remove();
    });

    it('lays out an element whose scene is rendered to a texture shown on the canvas', async () =>
    {
        const { renderer, canvas, world, input, overlay } = await setup();
        const texture = RenderTexture.create({ width: 128, height: 128 });

        renderer.render({ container: world, target: texture });
        renderer.render({ container: new Sprite(texture) });

        expect(input.parentNode).toBe(overlay);

        renderer.destroy();
        canvas.remove();
    });
});
