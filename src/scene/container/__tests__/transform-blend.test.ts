import { Container } from '../Container';
import { updateRenderGroupTransforms } from '../utils/updateRenderGroupTransforms';
import { DummyView } from './DummyView';

describe('Transform Blend Modes', () =>
{
    it('should not cause a rebuild if blend mode is changed on a layer', async () =>
    {
        const root = new Container({ isRenderGroup: true });

        root.renderGroup.structureDidChange = false;

        root.blendMode = 'add';

        expect(root.renderGroup.structureDidChange).toEqual(false);

        updateRenderGroupTransforms(root.renderGroup, true);

        expect(root.renderGroup.structureDidChange).toEqual(false);
    });

    it('should cause a rebuild if blend mode is changed on a layer that is a view', async () =>
    {
        const root = new Container({ isRenderGroup: true });
        const view = new DummyView({ isRenderGroup: true });

        root.addChild(view);

        updateRenderGroupTransforms(root.renderGroup, true);

        view.renderGroup.structureDidChange = false;

        view.blendMode = 'add';

        updateRenderGroupTransforms(root.renderGroup, true);

        expect(view.groupBlendMode).toEqual('add');
        expect(view.renderGroup.structureDidChange).toEqual(true);
    });

    it('should not cause a rebuild if blend mode is changed on a cached layer', async () =>
    {
        const root = new Container({ isRenderGroup: true });
        const view = new DummyView();

        view.cacheAsTexture(true);
        root.addChild(view);

        updateRenderGroupTransforms(root.renderGroup, true);

        view.renderGroup.structureDidChange = false;

        // the cached texture is what gets blended, not the content that is drawn into it
        view.blendMode = 'add';

        updateRenderGroupTransforms(root.renderGroup, true);

        expect(view.groupBlendMode).toEqual('add');
        expect(view.renderGroup.structureDidChange).toEqual(false);
    });

    it('should cause a rebuild if blend mode is changed on a child', async () =>
    {
        const root = new Container({ isRenderGroup: true });

        root.renderGroup.structureDidChange = false;

        const child = new Container();

        root.addChild(child);

        child.blendMode = 'add';

        expect(root.renderGroup.structureDidChange).toEqual(true);
    });

    it('should use the blend mode of a root that has no parent', async () =>
    {
        const root = new DummyView({ isRenderGroup: true, blendMode: 'add' });

        updateRenderGroupTransforms(root.renderGroup, true);

        expect(root.groupBlendMode).toEqual('add');

        root.renderGroup.structureDidChange = false;

        root.blendMode = 'inherit';

        updateRenderGroupTransforms(root.renderGroup, true);

        expect(root.groupBlendMode).toEqual('normal');
        expect(root.renderGroup.structureDidChange).toEqual(true);
    });

    it('should inherit blend modes on the scene graph', async () =>
    {
        const root = new Container({ isRenderGroup: true, label: 'root' });

        const container = new Container({ label: 'container' });

        const child = new Container({ label: 'child' });

        root.addChild(container);

        container.addChild(child);

        container.blendMode = 'add';

        updateRenderGroupTransforms(root.renderGroup, true);

        expect(child.groupBlendMode).toEqual('add');
    });

    it('should inherit blend modes when children swapped around on the scene graph', async () =>
    {
        const root = new Container({ isRenderGroup: true, label: 'root' });

        const container = new Container({ label: 'container' });
        const containerAdd = new Container({ label: 'containerAdd' });

        const child = new Container({ label: 'child' });

        root.addChild(container);
        root.addChild(containerAdd);

        container.addChild(child);

        containerAdd.blendMode = 'add';

        updateRenderGroupTransforms(root.renderGroup, true);

        expect(child.groupBlendMode).toEqual('normal');

        containerAdd.addChild(child);

        updateRenderGroupTransforms(root.renderGroup, true);

        expect(child.groupBlendMode).toEqual('add');
    });
});

// Test to cover
