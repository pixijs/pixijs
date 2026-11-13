import '../init';
import { getApp } from '@test-utils';
import { Rectangle } from '~/maths';
import { Container } from '~/scene';

import type { Application } from '~/app';

const attachedCanvases: HTMLCanvasElement[] = [];

function attachedCanvas(width = 128, height = 128): HTMLCanvasElement
{
    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;
    document.body.appendChild(canvas);
    attachedCanvases.push(canvas);

    return canvas;
}

afterEach(() =>
{
    attachedCanvases.forEach((canvas) => canvas.remove());
    attachedCanvases.length = 0;
});

function accessibleButton(): Container
{
    const button = new Container();

    button.accessible = true;
    button.hitArea = new Rectangle(0, 0, 10, 10);

    return button;
}

function overlayFor(app: Application, canvas: HTMLCanvasElement): HTMLElement
{
    return app.renderer.accessibility['_tracker'].get(canvas).div;
}

async function setup()
{
    const app = await getApp({ multiView: true, width: 128, height: 128, autoStart: false });

    document.body.appendChild(app.canvas);
    attachedCanvases.push(app.canvas);

    const panel = app.addView({ canvas: attachedCanvas() });

    app.renderer.accessibility.setAccessibilityEnabled(true);

    return { app, panel };
}

describe('AccessibilitySystem multiView ownership', () =>
{
    it('moves a div to the new view\'s overlay when its object moves between view stages', async () =>
    {
        const { app, panel } = await setup();
        const button = accessibleButton();

        panel.stage.addChild(button);

        for (let i = 0; i < 3; i++) app.render();

        expect(button._accessibleDiv.parentNode).toBe(overlayFor(app, panel.canvas));

        app.stage.addChild(button);

        for (let i = 0; i < 3; i++) app.render();

        expect(button._accessibleDiv.parentNode).toBe(app.renderer.accessibility.div);

        app.destroy(true, true);
    });

    it('moves a div out of a paused view\'s overlay when its object moves to another view', async () =>
    {
        const { app, panel } = await setup();
        const button = accessibleButton();

        panel.stage.addChild(button);
        app.render();

        expect(button._accessibleDiv.parentNode).toBe(overlayFor(app, panel.canvas));

        panel.enabled = false;
        app.stage.addChild(button);
        app.render();

        expect(button._accessibleDiv.parentNode).toBe(app.renderer.accessibility.div);
        expect(app.renderer.accessibility['_tracker'].get(panel.canvas).children).not.toContain(button);

        app.destroy(true, true);
    });

    it('keeps a div in its first overlay when one scene renders to two views', async () =>
    {
        const { app } = await setup();
        const mirror = app.addView({ canvas: attachedCanvas(), stage: app.stage });
        const button = accessibleButton();

        app.stage.addChild(button);
        app.render();

        const div = button._accessibleDiv;
        const records = new MutationObserver(() => null);

        records.observe(document.body, { childList: true, subtree: true });

        app.render();
        app.render();

        expect(records.takeRecords()).toHaveLength(0);
        expect(button._accessibleDiv).toBe(div);
        expect(div.parentNode).toBe(app.renderer.accessibility.div);
        expect(app.renderer.accessibility['_tracker'].get(mirror.canvas).children).not.toContain(button);

        records.disconnect();
        app.destroy(true, true);
    });
});
