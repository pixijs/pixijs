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

    it('should call a property handler once per event, after the handlers of its descendants', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const parent = stage.addChild(new Container());
        const child = parent.addChild(graphicsWithRect(0, 0, 100, 100));
        const calls: string[] = [];

        parent.eventMode = 'static';
        child.eventMode = 'static';

        parent.onpointerdown = () => { calls.push('parent'); };
        child.onpointerdown = () => { calls.push('child'); };

        const event = new FederatedPointerEvent(boundary);

        event.target = child;
        event.global.set(50, 50);
        event.type = 'pointerdown';

        boundary.dispatchEvent(event);

        expect(calls).toEqual(['child', 'parent']);
    });

    it('should not call an ancestor property handler after a descendant stops propagation', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const child = stage.addChild(graphicsWithRect(0, 0, 100, 100));
        const stageHandler = jest.fn();

        stage.eventMode = 'static';
        child.eventMode = 'static';

        stage.onpointerdown = stageHandler;
        child.onpointerdown = (e) => { e.stopPropagation(); };

        const event = new FederatedPointerEvent(boundary);

        event.target = child;
        event.global.set(50, 50);
        event.type = 'pointerdown';

        boundary.dispatchEvent(event);

        expect(stageHandler).not.toHaveBeenCalled();
    });

    it('should notify the capture phase through notifyTarget', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const child = stage.addChild(graphicsWithRect(0, 0, 100, 100));
        const phases: number[] = [];

        boundary['notifyTarget'] = (e) =>
        {
            phases.push(e.eventPhase);
        };

        stage.eventMode = 'static';
        child.eventMode = 'static';

        const event = new FederatedPointerEvent(boundary);

        event.target = child;
        event.global.set(50, 50);
        event.type = 'pointerdown';

        boundary.dispatchEvent(event);

        expect(phases).toEqual([event.CAPTURING_PHASE, event.AT_TARGET, event.BUBBLING_PHASE]);
    });

    it('should call a pointerupoutside property handler after a capture listener stops the pointerup', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const container = stage.addChild(new Container());
        const pressed = container.addChild(graphicsWithRect(0, 0, 100, 100));
        const released = stage.addChild(graphicsWithRect(100, 0, 100, 100));
        const handlerSpy = jest.fn();

        stage.eventMode = 'static';
        container.eventMode = 'static';
        pressed.eventMode = 'static';
        released.eventMode = 'static';

        stage.addEventListener('pointerup', (e) => e.stopPropagation(), true);
        container.onpointerupoutside = handlerSpy;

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
        boundary.mapEvent(off);

        expect(handlerSpy).toHaveBeenCalledOnce();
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

    it('should fire pointerout and mouseout on a reparented target still mounted under the root', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const containerA = stage.addChild(new Container());
        const containerB = stage.addChild(new Container());
        const child = containerA.addChild(graphicsWithRect(0, 0, 100, 100));
        const other = stage.addChild(graphicsWithRect(100, 0, 100, 100));

        containerA.interactive = true;
        containerB.interactive = true;
        child.interactive = true;
        other.interactive = true;

        const childOutSpy = jest.fn();
        const childMouseOutSpy = jest.fn();
        const containerAOutSpy = jest.fn();
        const containerBLeaveSpy = jest.fn();

        child.addEventListener('pointerout', childOutSpy);
        child.addEventListener('mouseout', childMouseOutSpy);
        containerA.addEventListener('pointerout', (e) =>
        {
            if (e.target === containerA) containerAOutSpy();
        });
        containerB.addEventListener('pointerleave', containerBLeaveSpy);

        const over = new FederatedPointerEvent(boundary);

        over.pointerId = 1;
        over.pointerType = 'mouse';
        over.type = 'pointermove';
        over.global.set(50, 50);

        boundary.mapEvent(over);

        // Reparent child to another mounted container under the same stage.
        containerB.addChild(child);

        const leave = new FederatedPointerEvent(boundary);

        leave.pointerId = 1;
        leave.pointerType = 'mouse';
        leave.type = 'pointermove';
        leave.global.set(150, 50);

        boundary.mapEvent(leave);

        expect(childOutSpy).toHaveBeenCalledOnce();
        expect(childMouseOutSpy).toHaveBeenCalledOnce();
        expect(containerAOutSpy).not.toHaveBeenCalled();
        expect(containerBLeaveSpy).toHaveBeenCalledOnce();
    });

    it('should fire pointerout on a reparented target when leaving the root boundary', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const containerA = stage.addChild(new Container());
        const containerB = stage.addChild(new Container());
        const child = containerA.addChild(graphicsWithRect(0, 0, 100, 100));

        containerA.interactive = true;
        containerB.interactive = true;
        child.interactive = true;

        const childOutSpy = jest.fn();
        const childMouseOutSpy = jest.fn();

        child.addEventListener('pointerout', childOutSpy);
        child.addEventListener('mouseout', childMouseOutSpy);

        const over = new FederatedPointerEvent(boundary);

        over.pointerId = 1;
        over.pointerType = 'mouse';
        over.type = 'pointerover';
        over.global.set(50, 50);

        boundary.mapEvent(over);

        containerB.addChild(child);

        const out = new FederatedPointerEvent(boundary);

        out.pointerId = 1;
        out.pointerType = 'mouse';
        out.type = 'pointerout';
        out.global.set(200, 200);

        boundary.mapEvent(out);

        expect(childOutSpy).toHaveBeenCalledOnce();
        expect(childMouseOutSpy).toHaveBeenCalledOnce();
    });

    it('should not fire spurious out/over when a hovered target is reparented while still under the pointer', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const containerA = stage.addChild(new Container());
        const containerB = stage.addChild(new Container());
        const child = containerA.addChild(graphicsWithRect(0, 0, 100, 100));

        containerA.interactive = true;
        containerB.interactive = true;
        child.interactive = true;
        stage.interactive = true;

        const move1 = new FederatedPointerEvent(boundary);

        move1.pointerId = 1;
        move1.pointerType = 'mouse';
        move1.type = 'pointermove';
        move1.global.set(50, 50);

        boundary.mapEvent(move1);

        const outSpy = jest.fn();
        const overSpy = jest.fn();

        containerA.addEventListener('pointerout', outSpy);
        child.addEventListener('pointerout', outSpy);
        child.addEventListener('pointerover', overSpy);

        containerB.addChild(child);

        const move2 = new FederatedPointerEvent(boundary);

        move2.pointerId = 1;
        move2.pointerType = 'mouse';
        move2.type = 'pointermove';
        move2.global.set(55, 55);

        boundary.mapEvent(move2);

        expect(outSpy).not.toHaveBeenCalled();
        expect(overSpy).not.toHaveBeenCalled();
    });

    it('should fire pointerupoutside on a reparented pressed target still mounted under the root', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const containerA = stage.addChild(new Container());
        const containerB = stage.addChild(new Container());
        const pressed = containerA.addChild(graphicsWithRect(0, 0, 100, 100));

        stage.addChild(graphicsWithRect(100, 0, 100, 100));

        containerA.interactive = true;
        containerB.interactive = true;
        pressed.interactive = true;

        const pressedOutsideSpy = jest.fn();
        const containerAOutsideSpy = jest.fn();
        const containerBOutsideSpy = jest.fn();

        pressed.addEventListener('pointerupoutside', pressedOutsideSpy);
        containerA.addEventListener('pointerupoutside', containerAOutsideSpy);
        containerB.addEventListener('pointerupoutside', containerBOutsideSpy);

        const down = new FederatedPointerEvent(boundary);

        down.pointerId = 1;
        down.button = 1;
        down.type = 'pointerdown';
        down.global.set(50, 50);

        boundary.mapEvent(down);

        containerB.addChild(pressed);

        const up = new FederatedPointerEvent(boundary);

        up.pointerId = 1;
        up.button = 1;
        up.type = 'pointerup';
        up.global.set(150, 50);

        boundary.mapEvent(up);

        expect(pressedOutsideSpy).toHaveBeenCalledOnce();
        expect(containerBOutsideSpy).toHaveBeenCalledOnce();
        expect(containerAOutsideSpy).not.toHaveBeenCalled();
    });

    it('should fall back to the mounted ancestor when a target is reparented to a detached container', () =>
    {
        const stage = new Container();
        const boundary = new EventBoundary(stage);
        const containerA = stage.addChild(new Container());
        const detached = new Container();
        const child = containerA.addChild(graphicsWithRect(0, 0, 100, 100));

        containerA.interactive = true;
        child.interactive = true;

        const childOutSpy = jest.fn();
        const containerAOutSpy = jest.fn();

        child.addEventListener('pointerout', childOutSpy);
        containerA.addEventListener('pointerout', (e) =>
        {
            if (e.target === containerA) containerAOutSpy();
        });

        const over = new FederatedPointerEvent(boundary);

        over.pointerId = 1;
        over.pointerType = 'mouse';
        over.type = 'pointerover';
        over.global.set(50, 50);

        boundary.mapEvent(over);

        detached.addChild(child);

        const out = new FederatedPointerEvent(boundary);

        out.pointerId = 1;
        out.pointerType = 'mouse';
        out.type = 'pointerout';
        out.global.set(200, 200);

        boundary.mapEvent(out);

        expect(childOutSpy).not.toHaveBeenCalled();
        expect(containerAOutSpy).toHaveBeenCalledOnce();
    });
});
