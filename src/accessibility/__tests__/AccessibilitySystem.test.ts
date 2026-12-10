import { AccessibilitySystem } from '../AccessibilitySystem';
import '../init';
import { attachCanvas, cleanupAfterEach, getWebGLRenderer, trackForCleanup } from '@test-utils';
import { Application } from '~/app';
import { Rectangle } from '~/maths';
import { RenderTexture } from '~/rendering';
import { Container } from '~/scene';

import type { WebGLOptions } from '~/rendering';

describe('AccessibilitySystem', () =>
{
    afterEach(() =>
    {
        jest.restoreAllMocks();
    });

    it('should be plugin for renderer', async () =>
    {
        const renderer = await getWebGLRenderer();

        expect(renderer.accessibility).toBeInstanceOf(AccessibilitySystem);
        renderer.destroy();
    });

    it('should remove touch hook when destroyed', async () =>
    {
        const renderer = await getWebGLRenderer();
        const system = new AccessibilitySystem(renderer, {
            phone: true,
        } as any);

        system.init({});
        const hookDiv = system.hookDiv;

        expect(hookDiv).toBeInstanceOf(HTMLElement);
        expect(document.body.contains(hookDiv)).toBe(true);
        system.destroy();
        expect(document.body.contains(hookDiv)).toBe(false);
        renderer.destroy();
    });

    it('should respect activation configuration options', async () =>
    {
        const renderer = await getWebGLRenderer();
        const system = new AccessibilitySystem(renderer);

        system.init({
            accessibilityOptions: {
                enabledByDefault: true,
                activateOnTab: false,
            },
        });

        expect(system.isActive).toBe(true);

        // Tab press should not activate when activateOnTab is false
        system.setAccessibilityEnabled(false);
        system['_onKeyDown'](new KeyboardEvent('keydown', { keyCode: 9, key: 'tab' }));
        expect(system.isActive).toBe(false);

        renderer.destroy();
    });

    it('should activate when tab is pressed by default', async () =>
    {
        const renderer = await getWebGLRenderer();
        const system = new AccessibilitySystem(renderer);

        system.init();

        system['_onKeyDown'](new KeyboardEvent('keydown', { keyCode: 9, key: 'tab' }));
        expect(system.isActive).toBe(true);

        system['_onMouseMove'](new MouseEvent('mousemove', { movementX: 10, movementY: 10 }));
        expect(system.isActive).toBe(false);

        renderer.destroy();
    });

    it('should register the keydown listener in init and keep it across activate and deactivate cycles', async () =>
    {
        const renderer = await getWebGLRenderer();
        const system = new AccessibilitySystem(renderer);

        const addSpy = jest.spyOn(globalThis, 'addEventListener');
        const removeSpy = jest.spyOn(globalThis, 'removeEventListener');
        const keydownAdds = () => addSpy.mock.calls.filter(([type]) => type === 'keydown');
        const keydownRemovals = () => removeSpy.mock.calls.filter(([type]) => type === 'keydown');

        system.init();

        const onKeyDown = system['_boundOnKeyDown'];
        const pressTab = () => onKeyDown(new KeyboardEvent('keydown', { keyCode: 9, key: 'tab' }));

        expect(keydownAdds()).toHaveLength(1);
        expect(addSpy).toHaveBeenCalledWith('keydown', onKeyDown, false);

        pressTab();
        expect(system.isActive).toBe(true);

        system.setAccessibilityEnabled(false);
        expect(system.isActive).toBe(false);
        expect(keydownAdds()).toHaveLength(1);

        pressTab();
        expect(system.isActive).toBe(true);
        expect(keydownAdds()).toHaveLength(1);

        system.destroy();
        expect(keydownRemovals()).toHaveLength(1);
        expect(removeSpy).toHaveBeenCalledWith('keydown', onKeyDown);

        renderer.destroy();
    });

    it('should not register a keydown listener when activateOnTab is false', async () =>
    {
        const renderer = await getWebGLRenderer();
        const system = new AccessibilitySystem(renderer);

        const addSpy = jest.spyOn(globalThis, 'addEventListener');

        system.init({ accessibilityOptions: { activateOnTab: false } });

        system.setAccessibilityEnabled(true);
        expect(system.isActive).toBe(true);
        system.setAccessibilityEnabled(false);
        expect(system.isActive).toBe(false);

        expect(addSpy.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(0);

        system.destroy();
        renderer.destroy();
    });

    it('builds the main overlay on tab even when enabledByDefault is false', async () =>
    {
        const renderer = await getWebGLRenderer();
        const system = new AccessibilitySystem(renderer);

        system.viewAdded(renderer.views[0]);

        // the canonical "accessibility off until Tab" config: participation must be decoupled from
        // activation timing, so the main view is still registered and the overlay builds on Tab
        system.init({
            accessibilityOptions: {
                enabledByDefault: false,
                activateOnTab: true,
            },
        });

        expect(system.isActive).toBe(false);
        expect(system.div).toBeNull();

        system['_onKeyDown'](new KeyboardEvent('keydown', { keyCode: 9, key: 'tab' }));

        expect(system.isActive).toBe(true);
        expect(system['_tracker'].mainView).not.toBeNull();
        expect(system.div).toBeInstanceOf(HTMLElement);

        renderer.destroy();
    });

    it('should not crash when scene graph contains Containers without children', async () =>
    {
        class CompleteContainer extends Container
        {
            calculateBounds() { /* noop */ }
            render() { /* noop */ }
        }

        const renderer = await getWebGLRenderer();
        const stage = new Container().addChild(new CompleteContainer());
        const system = new AccessibilitySystem(renderer);

        system.viewAdded(renderer.views[0]);

        system.init();

        system['_onKeyDown'](new KeyboardEvent('keydown', { keyCode: 9, key: 'tab' }));

        expect(() => renderer.render(stage)).not.toThrow();
        expect(system.isActive).toBe(true);
    });

    it('should allow programmatic control of accessibility', async () =>
    {
        const renderer = await getWebGLRenderer();
        const system = new AccessibilitySystem(renderer);

        system.init();

        system.setAccessibilityEnabled(true);
        expect(system.isActive).toBe(true);

        system.setAccessibilityEnabled(false);
        expect(system.isActive).toBe(false);

        renderer.destroy();
    });

    it('should render the correct type, title and tabIndex metadata in the debug div', async () =>
    {
        const renderer = await getWebGLRenderer();
        const system = new AccessibilitySystem(renderer);

        system.viewAdded(renderer.views[0]);

        system.init({
            accessibilityOptions: {
                enabledByDefault: true,
                debug: true
            }
        });

        const container = new Container();

        container.accessibleType = 'button';
        container.accessibleTitle = 'myCustomTitle';
        container.accessibleHint = 'myCustomHint';
        container.interactive = true;
        container.tabIndex = 2;

        system['_addChild'](container, system['_tracker'].mainView);

        const expectedInnerHTML = `type: button<br> title : myCustomTitle<br> tabIndex: 2`;

        expect(container._accessibleDiv.innerHTML).toBe(expectedInnerHTML);
        expect(container._accessibleDiv.style.color).toBe('');

        renderer.destroy();
    });

    it('should apply the correct accessibility properties to the debug div', async () =>
    {
        const renderer = await getWebGLRenderer();
        const system = new AccessibilitySystem(renderer);

        system.viewAdded(renderer.views[0]);

        system.init({
            accessibilityOptions: {
                enabledByDefault: true,
                debug: true
            }
        });

        const container = new Container();

        container.accessibleType = 'button';
        container.accessibleTitle = 'myCustomTitle';
        container.accessibleHint = 'myCustomHint';
        container.interactive = true;
        container.tabIndex = 2;

        system['_addChild'](container, system['_tracker'].mainView);

        expect(container._accessibleDiv.tabIndex).toBe(2);
        expect(container._accessibleDiv.type).toBe('button');
        expect(container._accessibleDiv.title).toBe('myCustomTitle');
        expect(container._accessibleDiv.getAttribute('aria-label')).toBe('myCustomHint');

        renderer.destroy();
    });

    it('should set accessibleText on the default button type, and on recycled divs', async () =>
    {
        const renderer = await getWebGLRenderer();

        const system = new AccessibilitySystem(renderer);

        system.viewAdded(renderer.views[0]);

        system.init({
            accessibilityOptions: {
                enabledByDefault: true
            }
        });

        const stage = new Container();

        // `accessibleType` defaults to 'button'
        const myButton = new Container();

        myButton.accessible = true;
        myButton.accessibleText = 'myButtonText';
        stage.addChild(myButton);

        renderer.render(stage);
        system.postrender();

        expect(myButton._accessibleDiv.tagName).toBe('BUTTON');
        expect(myButton._accessibleDiv.innerText).toBe('myButtonText');
        expect(myButton._accessibleDiv.style.color).toBe('transparent');

        const firstDiv = myButton._accessibleDiv;

        // Disable it so its div goes back to the pool
        myButton.accessible = false;
        renderer.render(stage);
        system.postrender();

        const myOtherButton = new Container();

        myOtherButton.accessible = true;
        myOtherButton.accessibleText = 'myOtherButtonText';
        stage.addChild(myOtherButton);

        renderer.render(stage);
        system.postrender();

        expect(myOtherButton._accessibleDiv).toBe(firstDiv);
        expect(myOtherButton._accessibleDiv.innerText).toBe('myOtherButtonText');

        renderer.destroy();
    });

    it('uses the correct HTMLElement type when recycling divs from the pool', async () =>
    {
        const renderer = await getWebGLRenderer();

        const system = new AccessibilitySystem(renderer);

        system.viewAdded(renderer.views[0]);

        system.init({
            accessibilityOptions: {
                enabledByDefault: true,
                debug: true
            }
        });

        const stage = new Container();

        // Create an accessible button
        const myButton = new Container();

        myButton.accessible = true;
        myButton.accessibleType = 'button';
        myButton.accessibleTitle = 'myButtonTitle';
        myButton.accessibleHint = 'myButtonHint';
        myButton.interactive = true;
        myButton.tabIndex = 2;
        stage.addChild(myButton);

        renderer.render(stage);
        system.postrender();

        expect(myButton._accessibleDiv.tagName).toBe('BUTTON');
        expect(myButton._accessibleDiv.type).toBe('button');
        expect(myButton._accessibleDiv.tabIndex).toBe(2);
        expect(myButton._accessibleDiv.getAttribute('aria-label')).toBe('myButtonHint');

        // Disable the button's accessibility behaviour
        myButton.accessible = false;
        renderer.render(stage);
        system.postrender();

        // Create a H1 accessible element in a later frame
        const myHeading = new Container();

        myHeading.accessible = true;
        myHeading.accessibleType = 'h1';
        myHeading.interactive = false;
        stage.addChild(myHeading);

        renderer.render(stage);
        system.postrender();

        // Assert that it did not reuse the <button> and instead created a <h1>
        expect(myHeading._accessibleDiv.tagName).toBe('H1');
        expect(myHeading._accessibleDiv.type).toBe('h1');
        expect(myHeading._accessibleDiv.tabIndex).toBe(0);
        expect(myHeading._accessibleDiv.hasAttribute('aria-label')).toBe(false);

        renderer.destroy();
    });

    it('recycled divs do not carry over metadata from the last use', async () =>
    {
        const renderer = await getWebGLRenderer();

        const system = new AccessibilitySystem(renderer);

        system.viewAdded(renderer.views[0]);

        system.init({
            accessibilityOptions: {
                enabledByDefault: true,
                debug: true
            }
        });

        const stage = new Container();

        // Create an accessible button
        const myButton1 = new Container();

        myButton1.accessible = true;
        myButton1.accessibleType = 'button';
        myButton1.accessibleTitle = 'myButton1Title';
        myButton1.accessibleHint = 'myButton1Hint';
        myButton1.interactive = true;
        myButton1.tabIndex = 2;
        stage.addChild(myButton1);

        renderer.render(stage);
        system.postrender();

        expect(myButton1._accessibleDiv.tabIndex).toBe(2);
        expect(myButton1._accessibleDiv.getAttribute('title')).toBe('myButton1Title');
        expect(myButton1._accessibleDiv.getAttribute('aria-label')).toBe('myButton1Hint');

        // Disable the button's accessibility behaviour
        myButton1.accessible = false;
        renderer.render(stage);
        system.postrender();

        // Create a new accessible button with different metadata
        const myButton2 = new Container();

        myButton2.accessible = true;
        myButton2.accessibleType = 'button';
        myButton2.interactive = false; // Don't make this one interactive
        // This time don't set accessibleTitle, accessibleHint or tabIndex
        stage.addChild(myButton2);

        renderer.render(stage);
        system.postrender();

        // Assert that we don't carry over metadata from myButton1
        // It was possible to end up with:
        // - the old tabIndex if container.interactive is false
        // - the old aria-label if container.accessibleHint is not set
        expect(myButton2._accessibleDiv.tabIndex).toBe(0);
        expect(myButton2._accessibleDiv.title).toBe('container 0');
        expect(myButton2._accessibleDiv.hasAttribute('aria-label')).toBe(false);

        renderer.destroy();
    });

    it('should accept accessibilityOptions through the public application options', async () =>
    {
        // `accessibilityOptions` is documented on AccessibilitySystem and used by the guides,
        // but the accessibility system is registered as an extension rather than a shared
        // system, so it is not picked up by ExtractRendererOptions. This asserts the option
        // is part of the public option type: without the mixin declaration this file does
        // not type check.
        const app = new Application();

        await app.init({
            accessibilityOptions: {
                enabledByDefault: true,
                deactivateOnMouseMove: false,
            },
        });

        expect(app.renderer.accessibility.isActive).toBe(true);

        app.destroy();
    });

    describe('overlay layout', () =>
    {
        cleanupAfterEach();

        /**
         * A renderer on the page with accessibility on and a stage of accessible children, each at its own spot
         * @param childCount - how many accessible children the stage holds
         * @param options - renderer options
         */
        async function setup(childCount: number, options: Partial<WebGLOptions> = {})
        {
            const renderer = trackForCleanup(await getWebGLRenderer({ width: 256, height: 256, ...options }));
            const stage = new Container();
            const children: Container[] = [];

            attachCanvas(renderer.canvas as HTMLCanvasElement, { width: 256, height: 256 });
            renderer.accessibility.setAccessibilityEnabled(true);

            for (let i = 0; i < childCount; i++)
            {
                const child = stage.addChild(new Container());

                child.accessible = true;
                child.hitArea = new Rectangle(i * 12, i * 8, 10, 10);
                children.push(child);
            }

            return { renderer, system: renderer.accessibility, stage, children };
        }

        it('creates a positioned div for every accessible child in one render', async () =>
        {
            const { renderer, system, stage, children } = await setup(20);

            renderer.render({ container: stage });

            expect(system.div.childElementCount).toBe(20);

            for (const child of children)
            {
                const { style, parentNode } = child._accessibleDiv;
                const hitArea = child.hitArea as Rectangle;

                expect(parentNode).toBe(system.div);
                expect([style.left, style.top]).toEqual([`${hitArea.x}px`, `${hitArea.y}px`]);
                expect([style.width, style.height]).toEqual(['10px', '10px']);
            }
        });

        it('removes only the div of a child hidden in the middle of the stage', async () =>
        {
            const { renderer, system, stage, children } = await setup(10);

            renderer.render({ container: stage });

            const hidden = children[4];
            const hiddenDiv = hidden._accessibleDiv;

            hidden.visible = false;
            renderer.render({ container: stage });

            expect(hidden._accessibleDiv).toBeNull();
            expect(hiddenDiv.parentNode).toBeNull();
            expect(system.div.childElementCount).toBe(9);

            for (const child of children)
            {
                if (child !== hidden) expect(child._accessibleDiv.parentNode).toBe(system.div);
            }
        });

        it('lays out the main overlay when useBackBuffer renders through a texture', async () =>
        {
            const { renderer, system, stage, children } = await setup(1, { useBackBuffer: true });

            renderer.render({ container: stage });

            expect(children[0]._accessibleDiv.parentNode).toBe(system.div);
        });

        it('lays out the main overlay on the next canvas render, not on a texture render', async () =>
        {
            const { renderer, system, stage, children } = await setup(1);
            const [child] = children;

            renderer.render({ container: stage });

            const div = child._accessibleDiv;

            child.position.set(30, 20);
            renderer.render({ container: new Container(), target: RenderTexture.create({ width: 64, height: 64 }) });

            expect(child._accessibleDiv).toBe(div);
            expect(div.parentNode).toBe(system.div);
            expect([div.style.left, div.style.top]).toEqual(['0px', '0px']);

            renderer.render({ container: stage });

            expect(child._accessibleDiv).toBe(div);
            expect([div.style.left, div.style.top]).toEqual(['30px', '20px']);
        });
    });
});
