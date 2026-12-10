import { Loader } from '../Loader';
import { loadTextures } from '../parsers/textures/loadTextures';
import { WorkerManager } from '../workers/WorkerManager';
import { basePath } from '@test-utils';

import type { Texture } from '~/rendering';

interface MockWorkerMessage
{
    data: any[];
    uuid: number;
    id: string;
}

interface MockWorkerInstance
{
    readonly posted: MockWorkerMessage[];
    readonly terminateCount: number;
    addEventListener: EventTarget['addEventListener'];
    removeEventListener: EventTarget['removeEventListener'];
    dispatchEvent: EventTarget['dispatchEvent'];
    postMessage: (message: MockWorkerMessage) => void;
    terminate: () => void;
    emitMessage: (data: Record<string, any>) => void;
}

function createMockWorker(): MockWorkerInstance
{
    const target = new EventTarget();
    const posted: MockWorkerMessage[] = [];
    let terminateCount = 0;

    return {
        posted,
        get terminateCount()
        {
            return terminateCount;
        },
        addEventListener: target.addEventListener.bind(target),
        removeEventListener: target.removeEventListener.bind(target),
        dispatchEvent: target.dispatchEvent.bind(target),
        postMessage(message: MockWorkerMessage)
        {
            posted.push(message);
        },
        terminate()
        {
            terminateCount++;
        },
        emitMessage(data: Record<string, any>)
        {
            target.dispatchEvent(new MessageEvent('message', { data }));
        },
    };
}

function installMockWorkers(): MockWorkerInstance[]
{
    const workers: MockWorkerInstance[] = [];

    function MockWorkerConstructor(): MockWorkerInstance
    {
        const worker = createMockWorker();

        workers.push(worker);

        return worker;
    }

    globalThis.Worker = MockWorkerConstructor as unknown as typeof Worker;

    return workers;
}

function waitForMessages(workers: MockWorkerInstance[], expectedCount: number): Promise<void>
{
    return new Promise((resolve, reject) =>
    {
        const deadline = Date.now() + 2000;

        const check = () =>
        {
            const count = workers.reduce((sum, worker) => sum + worker.posted.length, 0);

            if (count >= expectedCount)
            {
                resolve();

                return;
            }

            if (Date.now() > deadline)
            {
                reject(new Error(`Expected ${expectedCount} posted messages, got ${count}`));

                return;
            }

            setTimeout(check, 5);
        };

        check();
    });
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
        WorkerManager.reset();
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

    it('should terminate active workers and reject both active and queued loads on reset', async () =>
    {
        const workers = installMockWorkers();
        const maxWorkers = navigator.hardwareConcurrency || 4;
        const loads = Array.from({ length: maxWorkers + 1 }, (_, i) =>
            WorkerManager.loadImageBitmap(`stalled-${i}.png`).catch((err) => err));

        await waitForMessages(workers, maxWorkers);
        expect(workers).toHaveLength(maxWorkers);

        WorkerManager.reset();

        const results = await Promise.all(loads);

        for (const result of results)
        {
            expect(result).toBeInstanceOf(Error);
            expect((result as Error).message).toBe('WorkerManager has been reset before completion');
        }

        for (const worker of workers)
        {
            expect(worker.terminateCount).toBe(1);
        }
    });

    it('should ignore late messages from reset workers and close stale bitmaps', async () =>
    {
        const workers = installMockWorkers();
        const maxWorkers = navigator.hardwareConcurrency || 4;

        const staleLoad = WorkerManager.loadImageBitmap('stale.png').catch((err) => err);

        await waitForMessages(workers, 1);

        const staleWorker = workers[0];
        const staleUuid = staleWorker.posted[0].uuid;

        WorkerManager.reset();
        await staleLoad;

        const freshLoads = Array.from({ length: maxWorkers + 1 }, (_, i) =>
            WorkerManager.loadImageBitmap(`fresh-${i}.png`));

        await waitForMessages(workers, maxWorkers + 1);

        const freshWorkers = workers.slice(1);
        const close = jest.fn();

        staleWorker.emitMessage({
            uuid: staleUuid,
            id: 'loadImageBitmap',
            data: { close },
        });

        expect(close).toHaveBeenCalledTimes(1);
        expect(staleWorker.posted).toHaveLength(1);

        const totalDispatchedBeforeReply = freshWorkers.reduce((sum, worker) => sum + worker.posted.length, 0);

        expect(totalDispatchedBeforeReply).toBe(maxWorkers);

        for (let i = 0; i < freshWorkers.length; i++)
        {
            const msg = freshWorkers[i].posted[0];

            freshWorkers[i].emitMessage({
                uuid: msg.uuid,
                id: msg.id,
                data: `bitmap-${msg.data[0]}`,
            });
        }

        await waitForMessages(freshWorkers, maxWorkers + 1);

        const queuedWorker = freshWorkers.find((worker) => worker.posted.length === 2);

        expect(queuedWorker).toBeDefined();

        const queuedMsg = queuedWorker.posted[1];

        queuedWorker.emitMessage({
            uuid: queuedMsg.uuid,
            id: queuedMsg.id,
            data: `bitmap-${queuedMsg.data[0]}`,
        });

        const settled = await Promise.all(freshLoads);

        expect(settled).toHaveLength(maxWorkers + 1);
        expect(staleWorker.posted).toHaveLength(1);
    });

    it('should reject a load that is reset before it reaches the queue', async () =>
    {
        const workers = installMockWorkers();

        const oldLoad = WorkerManager.loadImageBitmap('old.png').catch((err) => err);

        WorkerManager.reset();

        const freshLoad = WorkerManager.loadImageBitmap('fresh.png');

        await waitForMessages(workers, 1);

        const oldResult = await oldLoad;

        expect(oldResult).toBeInstanceOf(Error);
        expect((oldResult as Error).message).toBe('WorkerManager has been reset before completion');

        const allUrls = workers.flatMap((worker) => worker.posted.map((msg) => msg.data[0]));

        expect(allUrls).toEqual(['fresh.png']);

        const freshWorker = workers[0];
        const freshMsg = freshWorker.posted[0];

        freshWorker.emitMessage({
            uuid: freshMsg.uuid,
            id: freshMsg.id,
            data: 'fresh-bitmap',
        });

        await expect(freshLoad).resolves.toBe('fresh-bitmap');
    });

    it('should terminate an idle worker once and recover cleanly on subsequent loads', async () =>
    {
        const workers = installMockWorkers();
        const firstLoad = WorkerManager.loadImageBitmap('first.png');

        await waitForMessages(workers, 1);

        const firstWorker = workers[0];
        const firstMsg = firstWorker.posted[0];

        firstWorker.emitMessage({
            uuid: firstMsg.uuid,
            id: firstMsg.id,
            data: 'first-bitmap',
        });

        await expect(firstLoad).resolves.toBe('first-bitmap');

        WorkerManager.reset();
        WorkerManager.reset();

        expect(firstWorker.terminateCount).toBe(1);

        const secondLoad = WorkerManager.loadImageBitmap('second.png');

        await waitForMessages(workers, 2);

        expect(workers).toHaveLength(2);
        expect(firstWorker.posted).toHaveLength(1);

        const secondWorker = workers[1];
        const secondMsg = secondWorker.posted[0];

        secondWorker.emitMessage({
            uuid: secondMsg.uuid,
            id: secondMsg.id,
            data: 'second-bitmap',
        });

        await expect(secondLoad).resolves.toBe('second-bitmap');
    });

    it('should keep the ImageBitmap support check cached across reset', async () =>
    {
        const before = WorkerManager.isImageBitmapSupported();

        WorkerManager.reset();

        const after = WorkerManager.isImageBitmapSupported();

        expect(after).toBe(before);
        await expect(after).resolves.toBe(true);
    });
});
