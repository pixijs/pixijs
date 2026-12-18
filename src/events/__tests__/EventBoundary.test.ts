import { EventBoundary } from '../EventBoundary';
import { FederatedPointerEvent } from '../FederatedPointerEvent';
import { getApp } from '@test-utils';
import { Rectangle } from '~/maths';
import { Container, Graphics } from '~/scene';

import type { Point } from '~/maths';

function graphicsWithRect(x: number, y: number, width: number, height: number)
{
    const graphics = new Graphics();

    graphics.context.beginPath().rect(x, y, width, height).fill(0);

    return graphics;
}

function id(container: Container, id: string)
{
    (container as any).__id = id;

    return container;
}

describe('EventBoundary', () =>
{
    beforeAll(async () =>
    {
        await getApp();
    });

    it('should expose a persistentDeviceId property defaulting to 0', () =>
    {
        const boundary = new EventBoundary(new Container());
        const event = new FederatedPointerEvent(boundary);

        expect(event.persistentDeviceId).toBe(0);

        event.persistentDeviceId = 7;
        expect(event.persistentDeviceId).toBe(7);
    });

    it('should fire capture, bubble events on the correct target', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());

        container.addChild(new Graphics().drawRect(0, 0, 100, 100));
        container.addChild(new Graphics().drawRect(80, 0, 100, 100));

        const target = container.addChild(
            new Graphics().drawRect(150, 0, 100, 100)
        );
        const event = new FederatedPointerEvent(boundary);
        const eventSpy = jest.fn();
        const captureSpy = jest.fn();
        const stageSpy = jest.fn();

        target.interactive = true;
        container.interactive = true;

        event.target = target;
        event.global.set(175, 50);
        event.type = 'click';

        target.addEventListener('click', eventSpy, true);
        target.addEventListener('click', {
            handleEvent(e)
            {
                expect(this).toBeDefined();
                expect(e.eventPhase).toEqual(e.AT_TARGET);

                eventSpy();
            }
        });
        container.addEventListener('click', captureSpy, true);
        stage.addEventListener('click', stageSpy);
        boundary.dispatchEvent(event);

        expect(eventSpy).toHaveBeenCalledTimes(2);
        expect(captureSpy).toHaveBeenCalledOnce();
        expect(captureSpy).toHaveBeenCalledBefore(eventSpy);
        expect(stageSpy).not.toHaveBeenCalled();
    });

    it('should set hit-test target to most specific ancestor if hit object is not interactive', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const target = container.addChild(graphicsWithRect(0, 0, 100, 100));

        container.interactive = true;
        target.interactive = false;

        const hitTestTarget = boundary.hitTest(50, 50);

        expect(hitTestTarget).toEqual(container);
    });

    it('should not fire an interaction event to its children if the display object is none', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const target = container.addChild(graphicsWithRect(0, 0, 100, 100));

        container.eventMode = 'none';
        target.interactive = true;

        expect(boundary.hitTest(50, 50)).toEqual(null);
    });

    it(`should not fire an interaction event if the display object is passive and interactiveChildren is false`, () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const target = container.addChild(graphicsWithRect(0, 0, 100, 100));

        container.eventMode = 'passive';
        container.interactiveChildren = false;
        target.interactive = true;

        expect(boundary.hitTest(50, 50)).toEqual(null);
    });

    it(`should not block an interaction event if the display object is a mask`, () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(id(new Container(), 'container'));
        const target = container.addChild(id(graphicsWithRect(0, 0, 100, 100), 'target'));
        const maskTarget = container.addChild(id(graphicsWithRect(0, 0, 100, 100), 'maskTarget'));
        const maskTargetChild = maskTarget.addChild(id(graphicsWithRect(0, 0, 100, 100), 'maskTargetChild'));

        // stage (EventBoundary)
        // + container (0,0,100,100)
        //   + target (0,0,100,100)
        //   + maskTarget (0,0,100,100) (mask of container)
        //     + maskTargetChild (0,0,100,100)

        container.interactive = true;
        container.mask = maskTarget;
        maskTarget.interactive = true;
        maskTargetChild.interactive = true;
        target.interactive = true;

        // todo: should this be set when something becomes a mask?
        maskTarget.eventMode = 'passive';
        maskTarget.interactiveChildren = false;

        let hitTest = boundary.hitTest(50, 50); // <-- hitTest = "maskTargetChild"

        expect(hitTest).toEqual(target);

        container.eventMode = 'passive';

        hitTest = boundary.hitTest(50, 50); // <-- hitTest = "maskTargetChild"

        expect(hitTest).toEqual(target);
    });

    it('should hit-test a target that is interactive auto, static, dynamic', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const targetAuto = container.addChild(graphicsWithRect(0, 0, 100, 100));
        const targetStatic = container.addChild(graphicsWithRect(100, 0, 100, 100));
        const targetDynamic = container.addChild(graphicsWithRect(200, 0, 100, 100));

        targetAuto.eventMode = 'auto';
        targetStatic.eventMode = 'static';
        targetDynamic.eventMode = 'dynamic';

        expect(boundary.hitTest(50, 50)).toEqual(null);
        expect(boundary.hitTest(150, 50)).toEqual(targetStatic);
        expect(boundary.hitTest(250, 50)).toEqual(targetDynamic);

        container.interactive = true;

        expect(boundary.hitTest(50, 50)).toEqual(container);
        expect(boundary.hitTest(150, 50)).toEqual(targetStatic);
        expect(boundary.hitTest(250, 50)).toEqual(targetDynamic);
    });

    it('should not block an interactive if display object is none', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const target = container.addChild(graphicsWithRect(0, 0, 100, 100));
        const blocker = container.addChild(graphicsWithRect(50, 0, 100, 100));

        container.interactive = true;
        target.interactive = true;
        blocker.eventMode = 'none';

        expect(boundary.hitTest(25, 50)).toEqual(target);
        expect(boundary.hitTest(75, 50)).toEqual(target);
    });

    it('should not register an interaction event if parent is set to none', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const target = container.addChild(graphicsWithRect(0, 0, 100, 100));
        const blocker = container.addChild(graphicsWithRect(50, 0, 100, 100));

        container.eventMode = 'none';
        target.interactive = true;
        blocker.interactive = true;

        expect(boundary.hitTest(25, 50)).toEqual(null);
        expect(boundary.hitTest(75, 50)).toEqual(null);
    });

    it('should hit-test correctly when using multiple interactive types', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(id(new Container(), 'container'));
        const target = container.addChild(id(graphicsWithRect(0, 0, 100, 100), 'target'));
        const autoBlocker = container.addChild(id(graphicsWithRect(0, 0, 25, 100), 'autoBlocker'));
        const activeBlocker = container.addChild(id(graphicsWithRect(75, 0, 25, 100), 'activeBlocker'));
        const noneBlocker = container.addChild(id(graphicsWithRect(25, 0, 50, 100), 'noneBlocker'));

        container.eventMode = 'passive';
        container.label = 'container';
        // this should be hit because it is interactive and parent is passive
        target.interactive = true;
        target.label = 'target';
        // this should block the target because it is interactive and parent is passive
        activeBlocker.interactive = true;
        activeBlocker.label = 'activeBlocker';
        // this should be ignored because it is not interactive and parent is passive
        autoBlocker.eventMode = 'auto';
        autoBlocker.label = 'autoBlocker';
        // this should be ignored because it is using none
        noneBlocker.eventMode = 'none';
        noneBlocker.label = 'noneBlocker';

        let hitTest = boundary.hitTest(12, 50);

        expect(hitTest.label).toEqual('target');
        expect(hitTest).toEqual(target); // hitTest = "target"

        hitTest = boundary.hitTest(50, 50); // hitTest = "activeBlocker"

        expect(hitTest.label).toEqual('target');
        expect(hitTest).toEqual(target);

        hitTest = boundary.hitTest(87, 50); // hitTest = "target"

        expect(hitTest.label).toEqual('activeBlocker');
        expect(hitTest).toEqual(activeBlocker);
    });

    it('should fire pointerupoutside only on relevant & still mounted targets', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const pressed = container.addChild(graphicsWithRect(0, 0, 100, 100));

        stage.addChild(graphicsWithRect(100, 0, 100, 100));

        const eventSpy = jest.fn();
        const containerSpy = jest.fn();
        const stageSpy = jest.fn();
        const stageOutsideSpy = jest.fn();

        stage.interactive = true;
        container.interactive = true;
        pressed.interactive = true;

        pressed.addEventListener('pointerupoutside', eventSpy);
        container.addEventListener('pointerupoutside', containerSpy);
        stage.addEventListener('pointerup', stageSpy);
        stage.addEventListener('pointerupoutside', stageOutsideSpy);

        const on = new FederatedPointerEvent(boundary);
        const off = new FederatedPointerEvent(boundary);

        on.pointerId = 1;
        on.button = 1;
        on.type = 'pointerdown';
        on.global.set(50, 50);

        off.pointerId = 1;
        off.button = 1;
        off.type = 'pointerup';
        off.global.set(150, 50);

        boundary.mapEvent(on);
        expect(boundary['trackingData'](1).pressTargetsByButton[1][2]).toEqual(pressed);

        pressed.destroy();
        boundary.mapEvent(off);

        // "pressed" unmounted so it shouldn't get a pointerupoutside
        expect(eventSpy).not.toHaveBeenCalled();

        // "container" still mounted so it should get pointerupoutside
        expect(containerSpy).toHaveBeenCalledOnce();

        // "stage" still ancestor of the hit "outside" on pointerup, so it get pointerup instead
        expect(stageOutsideSpy).not.toHaveBeenCalled();
        // not a "pointerupoutside"
        expect(stageSpy).toHaveBeenCalledOnce();
    });

    it('should fire pointerout on the most specific mounted ancestor of pointerover target', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const over = container.addChild(graphicsWithRect(0, 0, 100, 100));
        const to = stage.addChild(graphicsWithRect(100, 0, 100, 100));

        const orgOverSpy = jest.fn();
        const orgContainerOverSpy = jest.fn();
        const outSpy = jest.fn();
        const containerOutSpy = jest.fn();
        const toOverSpy = jest.fn();

        over.addEventListener('pointerover', orgOverSpy);
        container.addEventListener('pointerover', (e) =>
        {
            expect(e.target).toEqual(over);
            orgContainerOverSpy();
        });
        over.addEventListener('pointerout', outSpy);
        container.addEventListener('pointerout', (e) =>
        {
            expect(e.target).toEqual(container);
            containerOutSpy();
        });
        to.addEventListener('pointerover', toOverSpy);

        container.interactive = true;
        over.interactive = true;
        to.interactive = true;

        const on = new FederatedPointerEvent(boundary);
        const off = new FederatedPointerEvent(boundary);

        on.pointerId = 1;
        on.type = 'pointerover';
        on.global.set(50, 50);

        off.pointerId = 1;
        off.type = 'pointermove';
        off.global.set(150, 50);

        boundary.mapEvent(on);

        expect(orgOverSpy).toHaveBeenCalledOnce();
        expect(orgContainerOverSpy).toHaveBeenCalledOnce();

        over.destroy();
        boundary.mapEvent(off);

        expect(outSpy).not.toHaveBeenCalled();
        expect(containerOutSpy).toHaveBeenCalledOnce();
        expect(toOverSpy).toHaveBeenCalledOnce();
    });

    it('should notify each interactive ancestor of the hit target once per global move event', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const target = container.addChild(graphicsWithRect(0, 0, 100, 100));
        const other = stage.addChild(graphicsWithRect(200, 0, 100, 100));

        stage.eventMode = 'static';
        container.eventMode = 'static';
        target.eventMode = 'static';
        other.eventMode = 'static';

        const calls: string[] = [];
        const objects = { stage, container, target, other };

        for (const [name, obj] of Object.entries(objects))
        {
            obj.addEventListener('globalpointermove', () => calls.push(`${name}:globalpointermove`));
            obj.onglobalmousemove = () => calls.push(`${name}.on:globalmousemove`);
        }

        const move = new FederatedPointerEvent(boundary);

        move.pointerId = 1;
        move.pointerType = 'mouse';
        move.type = 'pointermove';
        move.global.set(50, 50);

        boundary.mapEvent(move);

        expect(calls.filter((c) => c.startsWith('container'))).toEqual([
            'container:globalpointermove',
            'container.on:globalmousemove',
        ]);
        expect(calls.filter((c) => c.startsWith('stage'))).toEqual([
            'stage:globalpointermove',
            'stage.on:globalmousemove',
        ]);
        expect(calls.filter((c) => c.startsWith('target'))).toEqual([
            'target:globalpointermove',
            'target.on:globalmousemove',
        ]);
        expect(calls.filter((c) => c.startsWith('other'))).toEqual([
            'other:globalpointermove',
            'other.on:globalmousemove',
        ]);
        expect(calls).toHaveLength(8);
    });

    it('should prune a parent once per move hit test, not once per child', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const a = stage.addChild(graphicsWithRect(0, 0, 100, 100));
        const b = stage.addChild(graphicsWithRect(0, 0, 100, 100));
        const c = stage.addChild(graphicsWithRect(0, 0, 100, 100));

        stage.eventMode = 'static';
        stage.hitArea = new Rectangle(0, 0, 10, 10);
        a.eventMode = 'static';
        b.eventMode = 'static';
        c.eventMode = 'static';

        const pruneFn = boundary['hitPruneFn'];
        let stagePruneCalls = 0;

        boundary['hitPruneFn'] = (container: Container, location: Point) =>
        {
            if (container === stage) stagePruneCalls++;

            return pruneFn(container, location);
        };

        boundary['_isPointerMoveEvent'] = true;

        // the point is over every child but outside the stage's hitArea, so nothing is hit
        expect(boundary.hitTest(50, 50)).toBeFalsy();
        // children are still collected for global move events, each once
        expect(boundary['_allInteractiveElements']).toEqual([c, b, a, stage]);
        // once for the children, once for the stage's own hit test
        expect(stagePruneCalls).toBe(2);
    });

    it('should only call listener once when using .once() to register listener', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const target1 = container.addChild(graphicsWithRect(0, 0, 100, 100));
        const target2 = container.addChild(graphicsWithRect(100, 0, 100, 100));

        target1.interactive = true;
        target2.interactive = true;

        // With a single listener
        const eventSpy1 = jest.fn();

        target1.once('click', eventSpy1);

        const event1 = new FederatedPointerEvent(boundary);

        event1.target = target1;
        event1.global.set(50, 50);
        event1.type = 'click';

        boundary.dispatchEvent(event1);
        boundary.dispatchEvent(event1);

        expect(eventSpy1).toHaveBeenCalledOnce();

        // With multiple listeners
        const eventSpy2 = jest.fn();
        const eventSpy3 = jest.fn();
        const eventSpy4 = jest.fn();

        target2.once('click', eventSpy2);
        target2.on('click', eventSpy3);
        target2.addEventListener('click', eventSpy4);

        const event2 = new FederatedPointerEvent(boundary);

        event2.target = target2;
        event2.global.set(150, 50);
        event2.type = 'click';

        boundary.dispatchEvent(event2);
        boundary.dispatchEvent(event2);

        expect(eventSpy2).toHaveBeenCalledOnce();
        expect(eventSpy3).toHaveBeenCalledTimes(2);
        expect(eventSpy4).toHaveBeenCalledTimes(2);
    });

    it('should be able to call all kinds of event listeners if root is interactive', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const child1 = container.addChild(graphicsWithRect(0, 0, 100, 100));

        stage.eventMode = 'static';
        child1.eventMode = 'static';

        const eventSpy1 = jest.fn();
        const eventSpy2 = jest.fn();
        const eventSpy3 = jest.fn();
        const eventSpy4 = jest.fn();

        stage.once('click', eventSpy1);
        stage.on('click', eventSpy2);
        stage.addEventListener('click', eventSpy3);
        stage.onclick = eventSpy4;

        const event1 = new FederatedPointerEvent(boundary);

        event1.target = stage;
        event1.global.set(50, 50);
        event1.type = 'click';

        boundary.dispatchEvent(event1);

        expect(eventSpy1).toHaveBeenCalledOnce();
        expect(eventSpy2).toHaveBeenCalledOnce();
        expect(eventSpy3).toHaveBeenCalledOnce();
        expect(eventSpy4).toHaveBeenCalledOnce();
    });

    it('should not call any event listeners if root is not interactive', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const child1 = container.addChild(graphicsWithRect(0, 0, 100, 100));

        child1.eventMode = 'static';

        const eventSpy1 = jest.fn();
        const eventSpy2 = jest.fn();
        const eventSpy3 = jest.fn();
        const eventSpy4 = jest.fn();

        stage.once('click', eventSpy1);
        stage.on('click', eventSpy2);
        stage.addEventListener('click', eventSpy3);
        stage.onclick = eventSpy4;

        const event1 = new FederatedPointerEvent(boundary);

        event1.target = stage;
        event1.global.set(50, 50);
        event1.type = 'click';

        boundary.dispatchEvent(event1);

        expect(eventSpy1).not.toHaveBeenCalled();
        expect(eventSpy2).not.toHaveBeenCalled();
        expect(eventSpy3).not.toHaveBeenCalled();
        expect(eventSpy4).not.toHaveBeenCalled();
    });

    it('should preserve modifier keys (ctrlKey, shiftKey, altKey, metaKey) in events', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const target = stage.addChild(graphicsWithRect(0, 0, 100, 100));

        target.interactive = true;

        const receivedEvents: FederatedPointerEvent[] = [];

        target.addEventListener('pointerdown', (e) =>
        {
            receivedEvents.push(e as FederatedPointerEvent);
        });

        // Create event with modifier keys
        const event = new FederatedPointerEvent(boundary);

        event.target = target;
        event.global.set(50, 50);
        event.type = 'pointerdown';
        event.ctrlKey = true;
        event.shiftKey = true;
        event.altKey = false;
        event.metaKey = true;
        event.button = 0;
        event.buttons = 1;

        boundary.dispatchEvent(event);

        expect(receivedEvents).toHaveLength(1);
        expect(receivedEvents[0].ctrlKey).toBe(true);
        expect(receivedEvents[0].shiftKey).toBe(true);
        expect(receivedEvents[0].altKey).toBe(false);
        expect(receivedEvents[0].metaKey).toBe(true);
        expect(receivedEvents[0].button).toBe(0);
        expect(receivedEvents[0].buttons).toBe(1);
    });

    describe('nested boundary', () =>
    {
        // stage > outer > { root > { pressed, sibling }, side }, with the boundary on root
        function setup()
        {
            const stage = new Container();
            const outer = stage.addChild(new Container());
            const root = outer.addChild(new Container());
            const pressed = root.addChild(graphicsWithRect(0, 0, 100, 100));
            const sibling = root.addChild(graphicsWithRect(200, 0, 100, 100));
            const side = outer.addChild(graphicsWithRect(600, 0, 100, 100));
            const boundary = new EventBoundary(root);
            const calls: string[] = [];
            const targets = { stage, outer, root, pressed, sibling, side };

            for (const target of Object.values(targets))
            {
                target.eventMode = 'static';
            }

            const types = [
                'pointerupoutside', 'mouseupoutside', 'rightupoutside', 'touchendoutside',
                'pointerleave', 'mouseleave', 'click', 'pointertap',
            ];

            for (const [name, target] of Object.entries(targets))
            {
                for (const type of types)
                {
                    target.addEventListener(type, () => calls.push(`${name} ${type}`));
                }
            }

            function send(type: string, x: number, pointerType = 'mouse', button = 0)
            {
                const event = new FederatedPointerEvent(boundary);

                event.pointerId = 1;
                event.pointerType = pointerType;
                event.button = button;
                event.type = type;
                event.global.set(x, 50);
                boundary.mapEvent(event);
            }

            return { boundary, calls, send, stage, root };
        }

        it.each([
            ['mouse', 0, 'mouseupoutside'],
            ['mouse', 2, 'rightupoutside'],
            ['pen', 0, 'mouseupoutside'],
            ['touch', 0, 'touchendoutside'],
        ])('should stop pointerupoutside at its root on a release over nothing (%s %i)', (pointerType, button, outside) =>
        {
            const { calls, send } = setup();

            send('pointerdown', 50, pointerType, button);
            calls.length = 0;
            send('pointerup', 500, pointerType, button);

            expect(calls).toEqual([
                'pressed pointerupoutside', `pressed ${outside}`,
                'root pointerupoutside', `root ${outside}`,
            ]);
        });

        it.each([
            ['mouse', 0, 'mouseupoutside'],
            ['mouse', 2, 'rightupoutside'],
            ['pen', 0, 'mouseupoutside'],
            ['touch', 0, 'touchendoutside'],
        ])('should stop pointerupoutside at its root on a release outside the canvas (%s %i)', (
            pointerType, button, outside,
        ) =>
        {
            const { calls, send } = setup();

            send('pointerdown', 50, pointerType, button);
            calls.length = 0;
            send('pointerupoutside', 500, pointerType, button);

            expect(calls).toEqual([
                'pressed pointerupoutside', `pressed ${outside}`,
                'root pointerupoutside', `root ${outside}`,
            ]);
        });

        it('should still click the press target on a release over it', () =>
        {
            const { calls, send } = setup();

            send('pointerdown', 50);
            calls.length = 0;
            send('pointerup', 50);

            expect(calls).toEqual(['pressed click', 'root click', 'pressed pointertap', 'root pointertap']);
        });

        it('should stop pointerleave at its root when the pointer moves onto nothing', () =>
        {
            const { calls, send } = setup();

            send('pointerover', 50);
            calls.length = 0;
            send('pointermove', 500);

            expect(calls).toEqual([
                'pressed pointerleave', 'pressed mouseleave',
                'root pointerleave', 'root mouseleave',
            ]);
        });

        it('should click the common ancestor on a release over a sibling', () =>
        {
            const { calls, send } = setup();

            send('pointerdown', 50);
            calls.length = 0;
            send('pointerup', 250);

            expect(calls).toEqual(['pressed pointerupoutside', 'pressed mouseupoutside', 'root click', 'root pointertap']);
        });

        it('should reach every container the press reached when the root moves down before the release', () =>
        {
            const { boundary, calls, send, stage, root } = setup();

            boundary.rootTarget = stage;
            send('pointerdown', 50);
            boundary.rootTarget = root;
            calls.length = 0;
            send('pointerup', 500);

            expect(calls).toEqual([
                'pressed pointerupoutside', 'pressed mouseupoutside',
                'root pointerupoutside', 'root mouseupoutside',
                'outer pointerupoutside', 'outer mouseupoutside',
                'stage pointerupoutside', 'stage mouseupoutside',
            ]);
        });

        it('should stop at the root the press was made under when the root moves up before the release', () =>
        {
            const { boundary, calls, send, stage } = setup();

            send('pointerdown', 50);
            boundary.rootTarget = stage;
            calls.length = 0;
            send('pointerupoutside', 500);

            expect(calls).toEqual([
                'pressed pointerupoutside', 'pressed mouseupoutside',
                'root pointerupoutside', 'root mouseupoutside',
            ]);
        });

        it('should click the common ancestor above the old root when the root moves up before the release', () =>
        {
            const { boundary, calls, send, stage } = setup();

            send('pointerdown', 50);
            boundary.rootTarget = stage;
            calls.length = 0;
            send('pointerup', 650);

            expect(calls).toEqual([
                'pressed pointerupoutside', 'pressed mouseupoutside',
                'root pointerupoutside', 'root mouseupoutside',
                'outer click', 'stage click', 'outer pointertap', 'stage pointertap',
            ]);
        });

        it('should reach every container the pointer entered when the root moves down before it leaves', () =>
        {
            const { boundary, calls, send, stage, root } = setup();

            boundary.rootTarget = stage;
            send('pointerover', 50);
            boundary.rootTarget = root;
            calls.length = 0;
            send('pointermove', 500);

            expect(calls).toEqual([
                'pressed pointerleave', 'pressed mouseleave',
                'root pointerleave', 'root mouseleave',
                'outer pointerleave', 'outer mouseleave',
                'stage pointerleave', 'stage mouseleave',
            ]);
        });

        it('should still click a container above the old root that the release hit when the root moves up', () =>
        {
            const { boundary, calls, send, stage } = setup();

            stage.hitArea = new Rectangle(0, 0, 1000, 100);
            send('pointerdown', 50);
            boundary.rootTarget = stage;
            calls.length = 0;
            send('pointerup', 900);

            expect(calls).toEqual([
                'pressed pointerupoutside', 'pressed mouseupoutside',
                'root pointerupoutside', 'root mouseupoutside',
                'stage click', 'stage pointertap',
            ]);
        });
    });
});
