import { RenderLayer } from '../../layers/RenderLayer';
import { Container } from '../Container';

describe('getGlobalVisibility', () =>
{
    it('reads local visibility on a detached container', () =>
    {
        const container = new Container();

        expect(container.getGlobalVisibility()).toBe(true);

        container.visible = false;
        expect(container.getGlobalVisibility()).toBe(false);
    });

    it('reflects ancestor changes across a render group before rendering', () =>
    {
        const root = new Container();
        const group = new Container({ parent: root, isRenderGroup: true });
        const child = new Container({ parent: group });

        root.visible = false;
        expect(child.visible).toBe(true);
        expect(child.getGlobalVisibility()).toBe(false);

        root.visible = true;
        expect(child.getGlobalVisibility()).toBe(true);
    });

    it('follows the new parent after reparenting', () =>
    {
        const hidden = new Container({ visible: false });
        const child = new Container({ parent: hidden });
        const shown = new Container();

        expect(child.getGlobalVisibility()).toBe(false);

        shown.addChild(child);
        expect(child.getGlobalVisibility()).toBe(true);
    });

    it('keeps visibility independent of alpha and renderability', () =>
    {
        const parent = new Container({ alpha: 0, renderable: false });
        const child = new Container({ parent });

        expect(child.getGlobalVisibility()).toBe(true);
    });

    it('checks both branches for a child of a layer attachment and respects detach', () =>
    {
        const logicalParent = new Container();
        const group = new Container({ parent: logicalParent });
        const child = new Container({ parent: group });
        const layerParent = new Container();
        const layer = layerParent.addChild(new RenderLayer());

        layer.attach(group);
        expect(child.getGlobalVisibility()).toBe(true);

        logicalParent.visible = false;
        expect(child.getGlobalVisibility()).toBe(false);

        logicalParent.visible = true;
        layerParent.visible = false;
        expect(child.getGlobalVisibility()).toBe(false);

        layer.detach(group);
        expect(child.getGlobalVisibility()).toBe(true);
    });

    it('reads the current layer after moving an attachment between layers', () =>
    {
        const root = new Container();
        const child = new Container({ parent: root });
        const hidden = new Container({ parent: root, visible: false });
        const first = hidden.addChild(new RenderLayer());
        const second = root.addChild(new RenderLayer());

        first.attach(child);
        expect(child.getGlobalVisibility()).toBe(false);

        second.attach(child);
        expect(child.getGlobalVisibility()).toBe(true);

        child.visible = false;
        expect(child.getGlobalVisibility()).toBe(false);
    });

    it('follows a layer attached directly to another layer', () =>
    {
        const root = new Container();
        const child = new Container({ parent: root });
        const inner = root.addChild(new RenderLayer());
        const hidden = new Container({ parent: root, visible: false });
        const outer = hidden.addChild(new RenderLayer());

        inner.attach(child);
        outer.attach(inner);
        expect(child.getGlobalVisibility()).toBe(false);

        outer.detach(inner);
        expect(child.getGlobalVisibility()).toBe(true);
    });

    it('checks the layer of a layer parent without treating the layer itself as a logical parent', () =>
    {
        const root = new Container();
        const child = new Container({ parent: root });
        const group = new Container({ parent: root });
        const layer = group.addChild(new RenderLayer());
        const outerGroup = new Container({ parent: root });
        const outerLayer = outerGroup.addChild(new RenderLayer());

        layer.attach(child);
        outerLayer.attach(group);
        layer.visible = false;
        expect(child.getGlobalVisibility()).toBe(true);

        outerGroup.visible = false;
        expect(child.getGlobalVisibility()).toBe(false);
    });
});
