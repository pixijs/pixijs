import { GCSystem } from '../GCSystem';
import { EventEmitter, type NOOP } from '~/utils';

import type { Renderer } from '../../types';
import type { GCable, GCData, GCSystemOptions } from '../GCSystem';

// Mock resource that implements GCable interface
function createMockResource(options: Partial<GCable> = {}): GCable & { once: jest.Mock; off: jest.Mock; unload: jest.Mock }
{
    const mockResource: GCable & { once: jest.Mock; off: jest.Mock; unload: jest.Mock; } = {
        _gpuData: {},
        _onTouch: jest.fn().mockImplementation((now: number) =>
        {
            mockResource._gcLastUsed = now;
        }),
        autoGarbageCollect: true,
        _gcLastUsed: -1,
        _gcData: null,
        unload: jest.fn() as any,
        once: jest.fn(),
        off: jest.fn(),
        ...options,
    };

    return mockResource;
}

// Mock renderer with scheduler
function createMockRenderer(): Renderer
{
    let handlerId = 1;
    const handlers = new Map<number, typeof NOOP>();

    return {
        scheduler: {
            repeat: jest.fn((callback: () => void, _frequency: number) =>
            {
                const id = handlerId++;

                handlers.set(id, callback);

                return id;
            }),
            cancel: jest.fn((id: number) =>
            {
                handlers.delete(id);
            }),
        },
        tick: 0,
        // Helper to trigger scheduler callbacks in tests
        _triggerScheduler: (id: number) =>
        {
            handlers.get(id)?.();
        },
    } as unknown as Renderer;
}

describe('GCSystem', () =>
{
    let gcSystem: GCSystem;
    let renderer: ReturnType<typeof createMockRenderer>;

    beforeEach(() =>
    {
        renderer = createMockRenderer();
        gcSystem = new GCSystem(renderer as Renderer);
    });

    afterEach(() =>
    {
        gcSystem.destroy();
    });

    describe('constructor', () =>
    {
        it('should create a new instance', () =>
        {
            expect(gcSystem).toBeInstanceOf(GCSystem);
        });
    });

    describe('init', () =>
    {
        it('should initialize with default options', () =>
        {
            gcSystem.init({} as GCSystemOptions);

            expect(gcSystem.maxUnusedTime).toBe(GCSystem.defaultOptions.gcMaxUnusedTime);
            expect(gcSystem.enabled).toBe(GCSystem.defaultOptions.gcActive);
        });

        it('should initialize with custom options', () =>
        {
            gcSystem.init({
                gcActive: false,
                gcMaxUnusedTime: 30000,
                gcFrequency: 5000,
            });

            expect(gcSystem.maxUnusedTime).toBe(30000);
            expect(gcSystem.enabled).toBe(false);
        });

        it('should override default options with provided options', () =>
        {
            gcSystem.init({
                gcActive: true,
                gcMaxUnusedTime: 120000,
                gcFrequency: 20000,
            });

            expect(gcSystem.maxUnusedTime).toBe(120000);
        });

        it('should keep the timestamp in whole milliseconds', () =>
        {
            const nowSpy = jest.spyOn(performance, 'now').mockReturnValue(1234.567);

            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 1000, gcFrequency: 100 });

            expect(gcSystem.now).toBe(1234);

            const renderGroup = { gcTick: 0, instructionSet: { gcTick: 0 }, renderGroupChildren: [] as any[] };
            const prerender = gcSystem['prerender'].bind(gcSystem);

            nowSpy.mockReturnValue(2345.678);
            prerender({ container: { renderGroup } as any });

            expect(gcSystem.now).toBe(2345);

            nowSpy.mockRestore();
        });
    });

    describe('enabled', () =>
    {
        it('should return false when not initialized', () =>
        {
            expect(gcSystem.enabled).toBe(false);
        });

        it('should return true after enabling', () =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });

            expect(gcSystem.enabled).toBe(true);
        });

        it('should schedule repeat when enabled', () =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });

            expect(renderer.scheduler.repeat).toHaveBeenCalled();
        });

        it('should cancel scheduler when disabled', () =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });
            gcSystem.enabled = false;

            expect(renderer.scheduler.cancel).toHaveBeenCalled();
            expect(gcSystem.enabled).toBe(false);
        });

        it('should be able to re-enable after disabling', () =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });
            gcSystem.enabled = false;
            gcSystem.enabled = true;

            expect(gcSystem.enabled).toBe(true);
            expect(renderer.scheduler.repeat).toHaveBeenCalledTimes(4);
        });

        it('should not double-enable if already enabled', () =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });
            gcSystem.enabled = true;

            expect(renderer.scheduler.repeat).toHaveBeenCalledTimes(2);
        });

        it('should not double-disable if already disabled', () =>
        {
            gcSystem.init({ gcActive: false, gcMaxUnusedTime: 60000, gcFrequency: 10000 });
            gcSystem.enabled = false;

            expect(renderer.scheduler.cancel).not.toHaveBeenCalled();
        });
    });

    describe('addResource', () =>
    {
        beforeEach(() =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });
        });

        it('should add a resource and set up GC data', () =>
        {
            const resource = createMockResource();

            gcSystem.addResource(resource, 'resource');

            expect(resource._gcData).not.toBeNull();
            expect(resource._gcData?.type).toBe('resource');
            expect(resource._gcData?.index).toBe(0);
        });

        it('should register unload listener', () =>
        {
            const resource = createMockResource();

            gcSystem.addResource(resource, 'resource');

            expect(resource.once).toHaveBeenCalledWith('unload', gcSystem.removeResource, gcSystem);
        });

        it('should touch existing resource if already tracked', () =>
        {
            const resource = createMockResource();

            gcSystem.addResource(resource, 'resource');
            const originalLastUsed = resource._gcLastUsed;

            // Wait a tiny bit to ensure time difference
            const laterTime = (originalLastUsed ?? 0) + 100;

            gcSystem.now = laterTime;

            gcSystem.addResource(resource, 'resource');

            expect(resource._gcLastUsed).toBe(laterTime);

            jest.restoreAllMocks();
        });

        it('should track multiple resources with correct indices', () =>
        {
            const resource1 = createMockResource();
            const resource2 = createMockResource();
            const resource3 = createMockResource();

            gcSystem.addResource(resource1, 'resource');
            gcSystem.addResource(resource2, 'resource');
            gcSystem.addResource(resource3, 'resource');

            expect(resource1._gcData?.index).toBe(0);
            expect(resource2._gcData?.index).toBe(1);
            expect(resource3._gcData?.index).toBe(2);
        });
    });

    describe('removeResource', () =>
    {
        beforeEach(() =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });
        });

        it('should remove a resource and clear GC data', () =>
        {
            const resource = createMockResource();

            gcSystem.addResource(resource, 'resource');
            gcSystem.removeResource(resource);

            expect(resource._gcData).toBeNull();
        });

        it('should do nothing if resource is not tracked', () =>
        {
            const resource = createMockResource();

            // Should not throw
            expect(() => gcSystem.removeResource(resource)).not.toThrow();
        });

        it('should perform O(1) removal by swapping with last element', () =>
        {
            const resource1 = createMockResource();
            const resource2 = createMockResource();
            const resource3 = createMockResource();

            gcSystem.addResource(resource1, 'resource');
            gcSystem.addResource(resource2, 'resource');
            gcSystem.addResource(resource3, 'resource');

            // Remove first resource
            gcSystem.removeResource(resource1);

            // resource3 should have been swapped to index 0
            expect(resource3._gcData?.index).toBe(0);
            expect(resource2._gcData?.index).toBe(1);
        });

        it('should handle removing last element correctly', () =>
        {
            const resource1 = createMockResource();
            const resource2 = createMockResource();

            gcSystem.addResource(resource1, 'resource');
            gcSystem.addResource(resource2, 'resource');

            gcSystem.removeResource(resource2);

            expect(resource1._gcData?.index).toBe(0);
            expect(resource2._gcData).toBeNull();
        });
    });

    describe('touch', () =>
    {
        beforeEach(() =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });
        });

        it('should update lastUsed timestamp', () =>
        {
            const resource = createMockResource();

            gcSystem.addResource(resource, 'resource');
            const originalLastUsed = resource._gcLastUsed;

            const laterTime = (originalLastUsed ?? 0) + 1000;

            gcSystem.now = laterTime;

            resource._gcLastUsed = laterTime;

            expect(resource._gcLastUsed).toBe(laterTime);

            jest.restoreAllMocks();
        });

        it('should call _onTouch callback if defined', () =>
        {
            const onTouch = jest.fn();
            const resource = createMockResource({ _onTouch: onTouch });

            gcSystem.addResource(resource, 'resource');
            resource._gcLastUsed = renderer.tick;

            expect(onTouch).toHaveBeenCalled();
        });
    });

    describe('run', () =>
    {
        beforeEach(() =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 1000, gcFrequency: 100 });
        });

        it('should keep recently used resources', () =>
        {
            const resource = createMockResource();

            gcSystem.addResource(resource, 'resource');
            gcSystem.run();

            expect(resource.unload).not.toHaveBeenCalled();
            expect(resource._gcData).not.toBeNull();
        });

        it('should garbage collect old resources', () =>
        {
            const resource = createMockResource();

            gcSystem.addResource(resource, 'resource');

            // Simulate resource being old
            resource._gcLastUsed = gcSystem.now - 2000;

            gcSystem.run();

            expect(resource.unload).toHaveBeenCalled();
            expect(resource._gcData).toBeNull();
        });

        it('should not garbage collect resources with autoGarbageCollect disabled', () =>
        {
            const resource = createMockResource({ autoGarbageCollect: false });

            gcSystem.addResource(resource, 'resource');

            // Simulate resource being old
            resource._gcLastUsed = gcSystem.now - 2000;

            gcSystem.run();

            expect(resource.unload).not.toHaveBeenCalled();
            expect(resource._gcData).not.toBeNull();
        });

        it('should update indices after garbage collection', () =>
        {
            const resource1 = createMockResource();
            const resource2 = createMockResource();
            const resource3 = createMockResource();

            gcSystem.addResource(resource1, 'resource');
            gcSystem.addResource(resource2, 'resource');
            gcSystem.addResource(resource3, 'resource');

            // Make middle resource old
            resource2._gcLastUsed = gcSystem.now - 2000;

            gcSystem.run();

            expect(resource2.unload).toHaveBeenCalled();
            expect(resource1._gcData?.index).toBe(0);
            expect(resource3._gcData?.index).toBe(1);
        });

        it('should remove unload listener when garbage collecting', () =>
        {
            const resource = createMockResource();

            gcSystem.addResource(resource, 'resource');
            resource._gcLastUsed = gcSystem.now - 2000;

            gcSystem.run();

            expect(resource.off).toHaveBeenCalledWith('unload', gcSystem.removeResource, gcSystem);
        });
    });

    describe('run with resources that emit unload', () =>
    {
        type UnloadingResource = EventEmitter & GCable & { unloadCount: number };

        // Mirrors TextureSource, Buffer and Geometry: unload() emits 'unload' synchronously, which fires the
        // listener the GC registered in addResource while the sweep is still walking the array.
        function createUnloadingResource(): UnloadingResource
        {
            const resource: UnloadingResource = Object.assign(new EventEmitter(), {
                _gpuData: {},
                _gcLastUsed: -1,
                _gcData: null as GCData | null,
                autoGarbageCollect: true,
                unloadCount: 0,
                unload: () =>
                {
                    resource.unloadCount++;
                    resource.emit('unload', resource);
                },
            });

            return resource;
        }

        let nowSpy: jest.SpyInstance;
        let managedResources: GCable[];

        function isTracked(resource: GCable): boolean
        {
            return !!resource._gcData && managedResources[resource._gcData.index] === resource;
        }

        function addStaleThenFresh(): [UnloadingResource, UnloadingResource, UnloadingResource]
        {
            const a = createUnloadingResource();
            const b = createUnloadingResource();
            const c = createUnloadingResource();

            gcSystem.addResource(a, 'resource');
            gcSystem.addResource(b, 'resource');
            gcSystem.addResource(c, 'resource');
            a._gcLastUsed = gcSystem.now - 2000;

            return [a, b, c];
        }

        beforeEach(() =>
        {
            nowSpy = jest.spyOn(performance, 'now').mockReturnValue(1_000_000);
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 1000, gcFrequency: 100 });
            managedResources = (gcSystem as any)._managedResources;
        });

        afterEach(() =>
        {
            nowSpy.mockRestore();
        });

        it('should keep tracking the resources after a stale one whose unload event fires mid-sweep', () =>
        {
            const [a, b, c] = addStaleThenFresh();

            gcSystem.run();

            expect(a.unloadCount).toBe(1);
            expect(a._gcData).toBeNull();
            expect(a.listenerCount('unload')).toBe(0);
            expect(isTracked(b)).toBe(true);
            expect(isTracked(c)).toBe(true);
            expect(managedResources).toHaveLength(2);
        });

        it('should survive an unload that cascades into another tracked resource', () =>
        {
            const [a, b, c] = addStaleThenFresh();

            // Like a Graphics listening to its GraphicsContext: unloading a takes b down with it
            a.on('unload', () => b.unload());

            expect(() => gcSystem.run()).not.toThrow();

            expect(a.unloadCount).toBe(1);
            expect(b.unloadCount).toBe(1);
            expect(a._gcData).toBeNull();
            expect(b._gcData).toBeNull();
            expect(isTracked(c)).toBe(true);
            expect(managedResources).toHaveLength(1);
        });

        it('should visit surviving entries once when unload removes earlier and later entries', () =>
        {
            const resources = Array.from({ length: 5 }, () => createUnloadingResource());
            const [a, b, c, d, e] = resources;
            const visit = jest.spyOn(gcSystem as any, 'runOnResource');

            resources.forEach((resource) => gcSystem.addResource(resource, 'resource'));
            c._gcLastUsed = gcSystem.now - 2000;
            c.on('unload', () =>
            {
                a.unload();
                b.unload();
                d.unload();
            });

            gcSystem.run();

            expect(visit.mock.calls.map(([resource]) => resource)).toEqual([a, b, c, e]);
            expect(resources.map((resource) => resource.unloadCount)).toEqual([1, 1, 1, 1, 0]);
            expect(managedResources).toEqual([e]);
            expect(isTracked(e)).toBe(true);
        });

        it('should collect every stale entry without skipping the entries after removals', () =>
        {
            const resources = Array.from({ length: 8 }, () => createUnloadingResource());
            const [first, , , , dependent] = resources;

            resources.forEach((resource) =>
            {
                gcSystem.addResource(resource, 'resource');
                resource._gcLastUsed = gcSystem.now - 2000;
            });
            first.on('unload', () => dependent.unload());

            gcSystem.run();

            expect(resources.map((resource) => resource.unloadCount)).toEqual(Array(8).fill(1));
            expect(resources.every((resource) => resource._gcData === null)).toBe(true);
            expect(managedResources).toHaveLength(0);
        });

        it('should defer new and re-registered resources until the next sweep', () =>
        {
            const [a, b, c] = addStaleThenFresh();
            const added = createUnloadingResource();
            const visit = jest.spyOn(gcSystem as any, 'runOnResource');

            a.on('unload', () =>
            {
                b.unload();
                gcSystem.addResource(b, 'resource');
                gcSystem.addResource(added, 'resource');
                b._gcLastUsed = gcSystem.now - 2000;
                added._gcLastUsed = gcSystem.now - 2000;
            });

            gcSystem.run();

            expect(visit.mock.calls.map(([resource]) => resource)).toEqual([a, c]);
            expect(b.unloadCount).toBe(1);
            expect(added.unloadCount).toBe(0);
            expect(managedResources).toEqual([c, b, added]);
            expect(managedResources.every(isTracked)).toBe(true);

            gcSystem.run();

            expect(b.unloadCount).toBe(2);
            expect(added.unloadCount).toBe(1);
            expect(managedResources).toEqual([c]);
            expect(isTracked(c)).toBe(true);
        });

        it('should ignore a recursive sweep requested by an unload listener', () =>
        {
            const [a, b, c] = addStaleThenFresh();
            const visit = jest.spyOn(gcSystem as any, 'runOnResource');

            a.on('unload', () => gcSystem.run());

            gcSystem.run();

            expect(a.unloadCount).toBe(1);
            expect(visit.mock.calls.map(([resource]) => resource)).toEqual([a, b, c]);
            expect(managedResources).toEqual([b, c]);
            expect(managedResources.every(isTracked)).toBe(true);
        });

        it('should compact removals and allow another sweep after an unload listener throws', () =>
        {
            const [a, b, c] = addStaleThenFresh();

            a.once('unload', () =>
            {
                b.unload();
                throw new Error('unload failed');
            });

            expect(() => gcSystem.run()).toThrow('unload failed');
            expect(managedResources).toEqual([a, c]);
            expect(managedResources.every(isTracked)).toBe(true);

            gcSystem.removeResource(c);

            expect(managedResources).toEqual([a]);

            gcSystem.run();

            expect(a.unloadCount).toBe(2);
            expect(managedResources).toHaveLength(0);
        });

        it('should allow destruction during an unload after another entry was removed', () =>
        {
            const [a, b, c] = addStaleThenFresh();

            a.on('unload', () =>
            {
                b.unload();
                gcSystem.destroy();
            });

            expect(() => gcSystem.run()).not.toThrow();
            expect(managedResources).toHaveLength(0);
            expect(c.listenerCount('unload')).toBe(0);
        });

        it('should re-register a collected resource and leave a still-tracked one alone', () =>
        {
            const [a, b, c] = addStaleThenFresh();

            gcSystem.run();

            gcSystem.addResource(a, 'resource');
            gcSystem.addResource(c, 'resource');

            expect(isTracked(a)).toBe(true);
            expect(isTracked(b)).toBe(true);
            expect(isTracked(c)).toBe(true);
            expect(managedResources).toHaveLength(3);
        });

        it('should re-register a collected resource whose unload listener touched it', () =>
        {
            const [a] = addStaleThenFresh();

            // Any use during unload (a bind, an upload) stamps the last-used time
            a.on('unload', () =>
            {
                a._gcLastUsed = gcSystem.now;
            });

            gcSystem.run();
            gcSystem.addResource(a, 'resource');

            expect(a.unloadCount).toBe(1);
            expect(isTracked(a)).toBe(true);
            expect(managedResources).toHaveLength(3);
        });

        it('should unload a resource while it is still tracked, then clear both sentinels', () =>
        {
            const [a] = addStaleThenFresh();
            let trackedDuringUnload = false;

            a.on('unload', () =>
            {
                trackedDuringUnload = isTracked(a);
            });

            gcSystem.run();

            expect(trackedDuringUnload).toBe(true);
            expect(a._gcData).toBeNull();
            expect(a._gcLastUsed).toBe(-1);
        });
    });

    describe('addResourceHash', () =>
    {
        beforeEach(() =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 1000, gcFrequency: 100 });
        });

        it('should add a resource hash entry', () =>
        {
            const context = { myHash: {} };

            gcSystem.addResourceHash(context, 'myHash', 'resource');

            // Run GC to verify hash is being processed
            gcSystem.run();

            // No errors should occur
            expect(true).toBe(true);
        });

        it('should sort hash entries by priority', () =>
        {
            const context1 = { hash1: {} };
            const context2 = { hash2: {} };
            const context3 = { hash3: {} };

            gcSystem.addResourceHash(context1, 'hash1', 'resource', 10);
            gcSystem.addResourceHash(context2, 'hash2', 'resource', 5);
            gcSystem.addResourceHash(context3, 'hash3', 'resource', 15);

            // Access private array to verify sorting
            const hashes = (gcSystem as any)._managedResourceHashes;

            expect(hashes[0].priority).toBe(5);
            expect(hashes[1].priority).toBe(10);
            expect(hashes[2].priority).toBe(15);
        });
    });

    describe('addCollection', () =>
    {
        beforeEach(() =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 1000, gcFrequency: 100 });
        });

        it('should add a hash collection entry', () =>
        {
            const context = { myHash: { key1: 'value1', key2: null } as Record<string, string | null> };

            gcSystem.addCollection(context, 'myHash', 'hash');

            const managedCollections = (gcSystem as any)._managedCollections;

            expect(managedCollections.length).toBe(1);
            expect(managedCollections[0].context).toBe(context);
            expect(managedCollections[0].collection).toBe('myHash');
            expect(managedCollections[0].type).toBe('hash');
        });

        it('should add an array collection entry', () =>
        {
            const context = { myArray: ['value1', null, 'value2'] as (string | null)[] };

            gcSystem.addCollection(context, 'myArray', 'array');

            const managedCollections = (gcSystem as any)._managedCollections;

            expect(managedCollections.length).toBe(1);
            expect(managedCollections[0].context).toBe(context);
            expect(managedCollections[0].collection).toBe('myArray');
            expect(managedCollections[0].type).toBe('array');
        });

        it('should track multiple collections', () =>
        {
            const context1 = { hash1: {} };
            const context2 = { array1: [] as (string | null)[] };
            const context3 = { hash2: {} };

            gcSystem.addCollection(context1, 'hash1', 'hash');
            gcSystem.addCollection(context2, 'array1', 'array');
            gcSystem.addCollection(context3, 'hash2', 'hash');

            const managedCollections = (gcSystem as any)._managedCollections;

            expect(managedCollections.length).toBe(3);
        });

        it('should clean hash collections when scheduler triggers', () =>
        {
            const context = {
                myHash: {
                    key1: 'value1',
                    key2: null,
                    key3: 'value3',
                    key4: undefined,
                } as Record<string, string | null | undefined>,
            };

            gcSystem.addCollection(context, 'myHash', 'hash');

            // Trigger the collections scheduler callback (second handler registered)
            const collectionsHandler = (gcSystem as any)._collectionsHandler;

            // eslint-disable-next-line jest/expect-expect
            (renderer as any)._triggerScheduler(collectionsHandler);

            // Hash should be cleaned (null/undefined entries removed)
            expect(context.myHash.key1).toBe('value1');
            expect(context.myHash.key3).toBe('value3');
            expect('key2' in context.myHash).toBe(false);
            expect('key4' in context.myHash).toBe(false);
        });

        it('should clean array collections when scheduler triggers', () =>
        {
            const context = {
                myArray: ['value1', null, 'value2', undefined, 'value3'] as (string | null | undefined)[],
            };

            gcSystem.addCollection(context, 'myArray', 'array');

            // Trigger the collections scheduler callback
            const collectionsHandler = (gcSystem as any)._collectionsHandler;

            // eslint-disable-next-line jest/expect-expect
            (renderer as any)._triggerScheduler(collectionsHandler);

            // Array should be cleaned (null/undefined entries removed)
            expect(context.myArray).toEqual(['value1', 'value2', 'value3']);
            expect(context.myArray.length).toBe(3);
        });

        it('should clean multiple collections of different types', () =>
        {
            const hashContext = {
                myHash: { a: 1, b: null, c: 3 } as Record<string, number | null>,
            };
            const arrayContext = {
                myArray: [1, null, 2, undefined, 3] as (number | null | undefined)[],
            };

            gcSystem.addCollection(hashContext, 'myHash', 'hash');
            gcSystem.addCollection(arrayContext, 'myArray', 'array');

            const collectionsHandler = (gcSystem as any)._collectionsHandler;

            // eslint-disable-next-line jest/expect-expect
            (renderer as any)._triggerScheduler(collectionsHandler);

            // Hash should be cleaned
            expect(Object.keys(hashContext.myHash)).toEqual(['a', 'c']);
            expect(hashContext.myHash.a).toBe(1);
            expect(hashContext.myHash.c).toBe(3);

            // Array should be cleaned
            expect(arrayContext.myArray).toEqual([1, 2, 3]);
        });

        it('should not modify hash if no null/undefined values exist', () =>
        {
            const originalHash = { key1: 'value1', key2: 'value2' };
            const context = { myHash: originalHash };

            gcSystem.addCollection(context, 'myHash', 'hash');

            const collectionsHandler = (gcSystem as any)._collectionsHandler;

            // eslint-disable-next-line jest/expect-expect
            (renderer as any)._triggerScheduler(collectionsHandler);

            // Hash should be the same reference (not replaced)
            expect(context.myHash).toBe(originalHash);
        });

        it('should clear managed collections on destroy', () =>
        {
            const context1 = { hash1: {} };
            const context2 = { array1: [] as unknown[] };

            gcSystem.addCollection(context1, 'hash1', 'hash');
            gcSystem.addCollection(context2, 'array1', 'array');

            gcSystem.destroy();

            const managedCollections = (gcSystem as any)._managedCollections;

            expect(managedCollections.length).toBe(0);
        });

        it('should cancel collections scheduler when GC is disabled', () =>
        {
            const context = { myHash: { a: null } as Record<string, number | null> };

            gcSystem.addCollection(context, 'myHash', 'hash');

            gcSystem.enabled = false;

            // Scheduler should have been cancelled
            expect(renderer.scheduler.cancel).toHaveBeenCalled();
        });
    });

    describe('runOnHash', () =>
    {
        beforeEach(() =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 1000, gcFrequency: 100 });
        });

        it('should initialize GC data for new resources in hash', () =>
        {
            const resource = createMockResource();
            const context = { myHash: { key1: resource } };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            expect(resource._gcLastUsed).not.toBe(-1);
        });

        it('should garbage collect old resources from hash', () =>
        {
            const resource = createMockResource();

            resource._gcData = {
                type: 'resource',
            };
            resource._gcLastUsed = gcSystem.now - 2000;

            const context = { myHash: { key1: resource } };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            expect(resource.unload).toHaveBeenCalled();
            // Resource entry is set to null (lazy cleanup - hash not replaced until threshold)
            expect(context.myHash.key1).toBeNull();
        });

        it('should call unload() before nulling the hash entry so listeners can still access the resource', () =>
        {
            const resource = createMockResource();

            resource._gcData = {
                type: 'resource',
            };
            resource._gcLastUsed = gcSystem.now - 2000;

            const context = { myHash: { key1: resource } as Record<string, GCable | null> };
            let hashEntryDuringUnload: GCable | null = null;

            resource.unload = jest.fn(() =>
            {
                hashEntryDuringUnload = context.myHash.key1;
            }) as any;

            gcSystem.addResourceHash(context, 'myHash', 'resource');

            gcSystem.run();

            expect(resource.unload).toHaveBeenCalled();
            expect(hashEntryDuringUnload).toBe(resource);
            expect(context.myHash.key1).toBeNull();
        });

        it('should keep recently used resources in hash', () =>
        {
            const resource = createMockResource();

            resource._gcData = {
                type: 'resource',
            };
            resource._gcLastUsed = gcSystem.now;

            const context = { myHash: { key1: resource } };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            expect(resource.unload).not.toHaveBeenCalled();
            expect(context.myHash.key1).toBe(resource);
        });

        it('should skip null entries in hash', () =>
        {
            const resource = createMockResource();
            const context = {
                myHash: {
                    key1: null,
                    key2: resource,
                } as Record<string, GCable | null>,
            };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            expect(resource._gcLastUsed).not.toBe(-1);
        });

        it('should not replace hash if nothing changed', () =>
        {
            const resource = createMockResource();

            resource._gcData = {
                type: 'resource',
            };
            resource._gcLastUsed = gcSystem.now;

            const originalHash = { key1: resource };
            const context = { myHash: originalHash };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            // Hash should be the same object (not replaced)
            expect(context.myHash).toBe(originalHash);
        });

        it('should set entry to null when resource is garbage collected (lazy cleanup)', () =>
        {
            const resource1 = createMockResource();
            const resource2 = createMockResource();

            resource1._gcData = {
                type: 'resource',
            };
            resource1._gcLastUsed = gcSystem.now - 2000;
            resource2._gcData = {
                type: 'resource',
            };
            resource2._gcLastUsed = gcSystem.now;

            const originalHash: Record<string, GCable | null> = { key1: resource1, key2: resource2 };
            const context = { myHash: originalHash };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            // Hash should be the same object (entries set to null, not replaced)
            expect(context.myHash).toBe(originalHash);
            // GC'd resource entry is set to null
            expect(context.myHash.key1).toBeNull();
            // Active resource remains
            expect(context.myHash.key2).toBe(resource2);
        });

        it('should not garbage collect resources with autoGarbageCollect disabled in hash', () =>
        {
            const resource = createMockResource({ autoGarbageCollect: false });

            resource._gcData = {
                type: 'resource',
            };
            resource._gcLastUsed = gcSystem.now - 2000;

            const context = { myHash: { key1: resource } };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            expect(resource.unload).not.toHaveBeenCalled();
            expect(context.myHash.key1).toBe(resource);
        });
    });

    describe('destroy', () =>
    {
        it('should disable GC', () =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });
            gcSystem.destroy();

            expect(gcSystem.enabled).toBe(false);
        });

        it('should remove all event listeners from resources', () =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });

            const resource1 = createMockResource();
            const resource2 = createMockResource();

            gcSystem.addResource(resource1, 'resource');
            gcSystem.addResource(resource2, 'resource');

            gcSystem.destroy();

            expect(resource1.off).toHaveBeenCalledWith('unload', gcSystem.removeResource, gcSystem);
            expect(resource2.off).toHaveBeenCalledWith('unload', gcSystem.removeResource, gcSystem);
        });

        it('should clear managed resources array', () =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });

            const resource = createMockResource();

            gcSystem.addResource(resource, 'resource');
            gcSystem.destroy();

            const managedResources = (gcSystem as any)._managedResources;

            expect(managedResources.length).toBe(0);
        });

        it('should clear managed resource hashes array', () =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 60000, gcFrequency: 10000 });

            const context = { myHash: {} };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.destroy();

            const managedHashes = (gcSystem as any)._managedResourceHashes;

            expect(managedHashes.length).toBe(0);
        });
    });

    describe('lazy hash replacement', () =>
    {
        // These tests rely on a fixed "now" to decide which resources are stale. Using the real
        // performance.now() made them order-dependent: under a full-suite run, real elapsed time
        // between marking a resource as recently-used and calling `run()` can vary with system
        // load, occasionally pushing it past `maxUnusedTime`. Mocking the clock removes that variance.
        let nowSpy: jest.SpyInstance;

        beforeEach(() =>
        {
            gcSystem.init({ gcActive: true, gcMaxUnusedTime: 1000, gcFrequency: 100 });
            nowSpy = jest.spyOn(performance, 'now').mockReturnValue(1_000_000);
        });

        afterEach(() =>
        {
            nowSpy.mockRestore();
        });

        it('should set GC\'d entry to null instead of replacing hash (below threshold)', () =>
        {
            const resource = createMockResource();

            resource._gcData = {
                type: 'resource',
            };
            resource._gcLastUsed = gcSystem.now - 2000;

            const originalHash: Record<string, GCable | null> = { key1: resource };
            const context = { myHash: originalHash };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            // Hash should NOT be replaced (same object reference)
            expect(context.myHash).toBe(originalHash);
            // Entry should be set to null
            expect(context.myHash.key1).toBeNull();
        });

        it('should not replace hash when GC\'d resources are below 10,000 threshold', () =>
        {
            const hash: Record<string, GCable | null> = {};

            // Add 100 resources that will be GC'd
            for (let i = 0; i < 100; i++)
            {
                const resource = createMockResource();

                resource._gcData = {
                    type: 'resource',
                };
                resource._gcLastUsed = performance.now() - 2000;
                hash[`old_${i}`] = resource;
            }

            // Add one valid resource
            const validResource = createMockResource();

            validResource._gcData = { type: 'resource' };
            validResource._gcLastUsed = performance.now();
            hash.valid = validResource;

            const context = { myHash: hash };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            // Hash should NOT be replaced
            expect(context.myHash).toBe(hash);
            // Old entries should be null
            expect(context.myHash.old_0).toBeNull();
            expect(context.myHash.old_99).toBeNull();
            // Valid resource remains
            expect(context.myHash.valid).toBe(validResource);
        });

        it('should replace hash when existing null entries reach 10,000 threshold', () =>
        {
            const hash: Record<string, GCable | null> = {};

            // Add 10,000 null entries
            for (let i = 0; i < 10000; i++)
            {
                hash[`null_${i}`] = null;
            }

            // Add one valid resource
            const resource = createMockResource();

            resource._gcData = { type: 'resource' };
            resource._gcLastUsed = performance.now();
            hash.valid = resource;

            const context = { myHash: hash };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            // Hash should be replaced (cleaned up)
            expect(context.myHash).not.toBe(hash);
            // Only the valid resource should remain
            expect(Object.keys(context.myHash).length).toBe(1);
            expect(context.myHash.valid).toBe(resource);
        });

        it('should replace hash when GC\'d resources cause null count to reach threshold', () =>
        {
            const hash: Record<string, GCable | null> = {};

            // Add 9,999 existing null entries (just below threshold)
            for (let i = 0; i < 9999; i++)
            {
                hash[`null_${i}`] = null;
            }

            // Add one resource that will be GC'd (this will push count to 10,000)
            const oldResource = createMockResource();

            oldResource._gcData = {
                type: 'resource',
            };
            oldResource._gcLastUsed = performance.now() - 2000;
            hash.old = oldResource;

            // Add one valid resource
            const validResource = createMockResource();

            validResource._gcData = { type: 'resource' };
            validResource._gcLastUsed = performance.now();
            hash.valid = validResource;

            const context = { myHash: hash };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            // Hash should be replaced when threshold is reached
            expect(context.myHash).not.toBe(hash);
            // Old resource should be cleaned up (not in new hash)
            expect('old' in context.myHash).toBe(false);
            // Valid resource should remain
            expect(context.myHash.valid).toBe(validResource);
            // Null entries should be cleaned up
            expect(Object.keys(context.myHash).length).toBe(1);
        });

        it('should accumulate null count from both existing nulls and GC\'d resources', () =>
        {
            const hash: Record<string, GCable | null> = {};

            // Add 5,000 existing null entries
            for (let i = 0; i < 5000; i++)
            {
                hash[`null_${i}`] = null;
            }

            // Add 5,000 resources that will be GC'd
            for (let i = 0; i < 5000; i++)
            {
                const resource = createMockResource();

                resource._gcData = {
                    type: 'resource',
                };
                resource._gcLastUsed = performance.now() - 2000;
                hash[`old_${i}`] = resource;
            }

            // Add one valid resource at the end
            const validResource = createMockResource();

            validResource._gcData = { type: 'resource' };
            validResource._gcLastUsed = performance.now();
            hash.valid = validResource;

            const context = { myHash: hash };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            // Hash should be replaced (5000 nulls + 5000 GC'd = 10000)
            expect(context.myHash).not.toBe(hash);
            // Only valid resource should remain
            expect(Object.keys(context.myHash).length).toBe(1);
            expect(context.myHash.valid).toBe(validResource);
        });

        it('should not replace hash when total nulls stay below threshold', () =>
        {
            const hash: Record<string, GCable | null> = {};

            // Add 4,999 existing null entries
            for (let i = 0; i < 4999; i++)
            {
                hash[`null_${i}`] = null;
            }

            // Add 4,999 resources that will be GC'd (total: 9,998, below threshold)
            for (let i = 0; i < 4999; i++)
            {
                const resource = createMockResource();

                resource._gcData = {
                    type: 'resource',
                };
                resource._gcLastUsed = performance.now() - 2000;
                hash[`old_${i}`] = resource;
            }

            // Add one valid resource
            const validResource = createMockResource();

            validResource._gcData = { type: 'resource' };
            validResource._gcLastUsed = performance.now();
            hash.valid = validResource;

            const context = { myHash: hash };

            gcSystem.addResourceHash(context, 'myHash', 'resource');
            gcSystem.run();

            // Hash should NOT be replaced (9,998 < 10,000)
            expect(context.myHash).toBe(hash);
            // Valid resource should remain
            expect(context.myHash.valid).toBe(validResource);
        });
    });

    describe('static properties', () =>
    {
        it('should have correct extension configuration', () =>
        {
            expect(GCSystem.extension.name).toBe('gc');
            expect(GCSystem.extension.type).toContain('webgl-system');
            expect(GCSystem.extension.type).toContain('webgpu-system');
        });

        it('should have correct default options', () =>
        {
            expect(GCSystem.defaultOptions.gcActive).toBe(true);
            expect(GCSystem.defaultOptions.gcMaxUnusedTime).toBe(60000);
            expect(GCSystem.defaultOptions.gcFrequency).toBe(30000);
        });
    });
});
