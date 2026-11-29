import { DOMContainer } from '../DOMContainer';
import '../init';
import { attachCanvas, cleanupAfterEach, getWebGLRenderer, trackForCleanup } from '@test-utils';
import { RenderTexture } from '~/rendering';
import { Container, Sprite } from '~/scene';

async function setup()
{
    const renderer = trackForCleanup(await getWebGLRenderer({ width: 128, height: 128 }));
    const world = new Container();
    const input = document.createElement('input');

    attachCanvas(renderer.canvas as HTMLCanvasElement, { width: 128, height: 128 });
    world.addChild(new DOMContainer({ element: input }));

    return { renderer, world, input, overlay: renderer.renderPipes.dom['_domElement'] as HTMLDivElement };
}

describe('DOMPipe custom render loops on one canvas', () =>
{
    cleanupAfterEach();

    it('keeps an element when a second pass renders a container without it', async () =>
    {
        const { renderer, world, input, overlay } = await setup();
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
    });

    it('lays out an element whose scene is rendered to a texture shown on the canvas', async () =>
    {
        const { renderer, world, input, overlay } = await setup();
        const texture = RenderTexture.create({ width: 128, height: 128 });

        renderer.render({ container: world, target: texture });
        renderer.render({ container: new Sprite(texture) });

        expect(input.parentNode).toBe(overlay);
    });
});
