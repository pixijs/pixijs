/**
 * Resolves after the given number of milliseconds.
 * @param ms - The delay in milliseconds.
 */
export function wait(ms: number): Promise<void>
{
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export function nextTick(): Promise<void>
{
    return wait(0);
}

/**
 * Polls `check` until it returns true, for state the browser changes in its own time, such as a
 * `ResizeObserver` callback
 *
 * Polling with `setTimeout` lets the browser run frames and observers between checks.
 * @param check - returns true once the awaited state is reached
 * @param timeoutMs - how long to poll before rejecting
 * @returns a promise that resolves once `check` passes, or rejects naming the check at the deadline
 */
export function waitFor(check: () => boolean, timeoutMs = 2000): Promise<void>
{
    const deadline = performance.now() + timeoutMs;

    return new Promise((resolve, reject) =>
    {
        const poll = (): void =>
        {
            if (check())
            {
                resolve();
            }
            else if (performance.now() >= deadline)
            {
                reject(new Error(`waitFor: still false after ${timeoutMs}ms: ${check.toString()}`));
            }
            else
            {
                setTimeout(poll, 10);
            }
        };

        poll();
    });
}
