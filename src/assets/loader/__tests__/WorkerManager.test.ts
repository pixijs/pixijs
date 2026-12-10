import { Loader } from '../Loader';
import { loadTextures } from '../parsers/textures/loadTextures';
import { WorkerManager } from '../workers/WorkerManager';
import { basePath } from '@test-utils';

import type { Texture } from '~/rendering';

/**
 * A worker that only answers loads for healthy urls. Anything under
 * `/hang/` never gets a reply, like a fetch stuck on a half-open connection.
 */
class HangingWorker
{
    static instances: HangingWorker[] = [];
    terminated = false;
    posted: { data: any[]; uuid: number; id: string }[] = [];
    private readonly _listeners: ((event: any) => void)[] = [];

    constructor()
    {
        HangingWorker.instances.push(this);
    }

    addEventListener(_type: string, listener: (event: any) => void): void
    {
        // eslint-disable-next-line jest/expect-expect
        this._listeners.push(listener);
    }

    postMessage(message: { data: any[]; uuid: number; id: string }): void
    {
        // eslint-disable-next-line jest/expect-expect
        this.posted.push(message);

        const [src] = message.data;

        if (typeof src === 'string' && src.includes('/hang/'))
        {
            return; // never answers, the fetch is stalled
        }

        // healthy load: answer on the next tick, like a real worker would
        setTimeout(() =>
        {
            const event = {
                data: { data: { width: 1, height: 1 }, uuid: message.uuid, id: message.id },
                target: this,
            };

            // eslint-disable-next-line jest/expect-expect
            this._listeners.forEach((listener) => listener(event));
        }, 0);
    }

    terminate(): void
    {
        this.terminated = true;
    }

    /**
     * Deliver a result for a task that already settled, like a terminated worker answering late.
     * @param uuid - The UUID of the settled task to answer for.
     */
    answerLate(uuid: number): void
    {
        // eslint-disable-next-line jest/expect-expect
        this._listeners.forEach((listener) => listener({
            data: { data: { width: 1, height: 1 }, uuid, id: 'loadImageBitmap' },
            target: this,
        }));
    }
}

/** A worker that never answers anything. */
class SilentWorker
{
    terminated = false;
    posted: { data: any[]; uuid: number; id: string }[] = [];
    private readonly _listeners: ((event: any) => void)[] = [];

    addEventListener(_type: string, listener: (event: any) => void): void
    {
        // eslint-disable-next-line jest/expect-expect
        this._listeners.push(listener);
    }

    postMessage(message: { data: any[]; uuid: number; id: string }): void
    {
        // eslint-disable-next-line jest/expect-expect
        this.posted.push(message);
    }

    terminate(): void
    {
        this.terminated = true;
    }
}

describe('WorkerManager', () =>
{
    const OriginalWorker = globalThis.Worker;
    let frame: HTMLIFrameElement;

    function loadBunny(): Promise<Texture>
    {
        const loader = new Loader();

        loader['_parsers'].push(loadTextures);

        return loader.load<Texture>(`${basePath}textures/bunny.png`);
    }

    afterEach(() =>
    {
        globalThis.Worker = OriginalWorker;
        frame?.remove();
        frame = undefined;
        jest.restoreAllMocks();
        WorkerManager['_isImageBitmapSupported'] = undefined;
    });

    it('should load images without a worker when the page CSP blocks blob workers', async () =>
    {
        frame = document.createElement('iframe');
        frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'">`;

        await new Promise((resolve) =>
        {
            frame.addEventListener('load', resolve);
            document.body.appendChild(frame);
        });

        // A CSP can't be lifted from this window once set, so borrow the Worker of a frame that has one.
        globalThis.Worker = (frame.contentWindow as Window & typeof globalThis).Worker;

        const texture = await loadBunny();

        expect(texture.source.resource).toBeInstanceOf(ImageBitmap);
        expect(texture.width).toBe(26);
        await expect(WorkerManager.isImageBitmapSupported()).resolves.toBe(false);
    });

    it('should load images without a worker when the check worker script fails to load', async () =>
    {
        const revokedUrl = URL.createObjectURL(new Blob(['']));

        URL.revokeObjectURL(revokedUrl);

        // The failure has to arrive as an 'error' event, not as a throw from the constructor.
        expect(() => new Worker(revokedUrl).terminate()).not.toThrow();

        jest.spyOn(URL, 'createObjectURL').mockReturnValueOnce(revokedUrl);

        const texture = await loadBunny();

        expect(texture.source.resource).toBeInstanceOf(ImageBitmap);
        expect(texture.width).toBe(26);
        await expect(WorkerManager.isImageBitmapSupported()).resolves.toBe(false);
    });

    it('should report ImageBitmap support when the check worker starts', async () =>
    {
        await expect(WorkerManager.isImageBitmapSupported()).resolves.toBe(true);
    });

    describe('stalled loads', () =>
    {
        const maxWorkers = (navigator.hardwareConcurrency || 4);
        const hangUrl = (i: number): string => `https://example.com/hang/${i}.png`;
        const okUrl = 'https://example.com/ok.png';

        beforeEach(() =>
        {
            HangingWorker.instances.length = 0;
            globalThis.Worker = HangingWorker as unknown as typeof Worker;
            WorkerManager.reset();
        });

        afterEach(() =>
        {
            WorkerManager.reset();
            globalThis.Worker = OriginalWorker;
        });

        it('should time out a stalled worker load and terminate its worker', async () =>
        {
            await expect(
                WorkerManager.loadImageBitmap(hangUrl(0), undefined, 50),
            ).rejects.toThrow('[WorkerManager.loadImageBitmap] Timed out loading');

            expect(HangingWorker.instances).toHaveLength(1);
            expect(HangingWorker.instances[0].terminated).toBe(true);
            // the pool slot is freed again
            expect(WorkerManager['_createdWorkers']).toBe(0);
        });

        it('should let a healthy load complete once stalled loads time out', async () =>
        {
            const stalled = Array.from({ length: maxWorkers }, (_v, i) =>
                WorkerManager.loadImageBitmap(hangUrl(i), undefined, 50));

            // give the stalled loads a tick to occupy every worker
            await new Promise((resolve) => setTimeout(resolve, 0));

            const healthy = WorkerManager.loadImageBitmap(okUrl, undefined, 1000);

            await expect(Promise.allSettled(stalled)).resolves.toEqual(
                Array.from({ length: maxWorkers }, () => expect.objectContaining({ status: 'rejected' })),
            );
            await expect(healthy).resolves.toEqual({ width: 1, height: 1 });
        });

        it('should terminate busy workers and reject queued loads on reset', async () =>
        {
            const stalled = Array.from({ length: maxWorkers }, (_v, i) =>
                WorkerManager.loadImageBitmap(hangUrl(i)));

            // give the stalled loads a tick to occupy every worker
            await new Promise((resolve) => setTimeout(resolve, 0));

            // this one only queues, no worker is free for it
            const queued = WorkerManager.loadImageBitmap(okUrl);

            // let the load reach the queue (its _run awaits worker init first)
            await new Promise((resolve) => setTimeout(resolve, 0));

            WorkerManager.reset();

            await expect(Promise.allSettled(stalled)).resolves.toEqual(
                Array.from({ length: maxWorkers }, () => expect.objectContaining({ status: 'rejected' })),
            );
            await expect(queued).rejects.toThrow('WorkerManager has been reset before completion');
            expect(HangingWorker.instances.every((worker) => worker.terminated)).toBe(true);
            expect(WorkerManager['_createdWorkers']).toBe(0);
        });

        it('should not return a terminated worker to the pool after a late message', async () =>
        {
            const stalled = WorkerManager.loadImageBitmap(hangUrl(0), undefined, 50);

            await expect(stalled).rejects.toThrow('Timed out');

            const worker = HangingWorker.instances[0];

            expect(worker.terminated).toBe(true);

            // the worker answers anyway, after it was already reclaimed
            worker.answerLate(worker.posted[0].uuid);

            expect(WorkerManager['_workerPool']).not.toContain(worker);
        });
    });

    describe('per-asset loadTextures overrides', () =>
    {
        it('should load a texture on the main thread when data.preferWorkers is false', async () =>
        {
            // Break workers entirely: if the override is ignored the load
            // goes through the (stubbed) worker path and never resolves.
            const OriginalWorkerLocal = globalThis.Worker;

            globalThis.Worker = SilentWorker as unknown as typeof Worker;

            const loader = new Loader();

            loader['_parsers'].push(loadTextures);

            const texture = await loader.load<Texture>({
                src: `${basePath}textures/bunny.png`,
                data: { preferWorkers: false },
            });

            expect(texture.source.resource).toBeInstanceOf(ImageBitmap);
            expect(texture.width).toBe(26);

            globalThis.Worker = OriginalWorkerLocal;
        });

        it('should time out a stalled worker load when data.loadTimeout is set', async () =>
        {
            const OriginalWorkerLocal = globalThis.Worker;

            globalThis.Worker = SilentWorker as unknown as typeof Worker;
            // skip the support check worker, it would hang on the stub too
            WorkerManager['_isImageBitmapSupported'] = Promise.resolve(true);

            const loader = new Loader();

            loader['_parsers'].push(loadTextures);

            await expect(loader.load({
                src: 'https://example.com/hang/0.png',
                data: { loadTimeout: 50 },
            })).rejects.toThrow('Timed out loading');

            globalThis.Worker = OriginalWorkerLocal;
            WorkerManager.reset();
        });
    });
});
