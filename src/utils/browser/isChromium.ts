import { DOMAdapter } from '../../environment/adapter';

/**
 * Checks if the page runs on Chromium: Chrome, Edge, Opera, Electron and so on. On iOS these browsers use WebKit.
 * @returns `true` on Chromium
 * @internal
 */
export function isChromium(): boolean
{
    const { userAgent } = DOMAdapter.get().getNavigator();

    return (/Chrome\/|Chromium\//).test(userAgent);
}
