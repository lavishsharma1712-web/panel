/** @vitest-environment jsdom */

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useServerTerminal } from './useServerTerminal';

const mocks = vi.hoisted(() => ({
    serverId: 'server-one',
    socket: { send: vi.fn() },
    scrollSnapshot: { viewportY: 0 },
}));

vi.mock('@/api/server/queries', () => ({
    useCurrentServerIdentifier: () => mocks.serverId,
}));
vi.mock('@/plugins/usePermissions', () => ({
    usePermissions: () => [true],
}));
vi.mock('@/state/server', () => ({
    useSocketConnected: () => true,
    useSocketInstance: () => mocks.socket,
}));
vi.mock('./useConsoleSocketLogs', () => ({
    useConsoleSocketLogs: vi.fn(),
}));
vi.mock('./useTerminal', () => ({
    useTerminal: () => ({
        ref: vi.fn(),
        retry: vi.fn(),
        scroll: {
            subscribe: () => () => {},
            getSnapshot: () => mocks.scrollSnapshot,
        },
        terminal: { current: null },
        terminalError: null,
        terminalReady: true,
    }),
}));

beforeEach(() => {
    mocks.serverId = 'server-one';
    mocks.socket.send.mockReset();
    localStorage.clear();
});

afterEach(cleanup);

describe('useServerTerminal command history', () => {
    it('keeps commands in memory and removes legacy localStorage entries', () => {
        localStorage.setItem('server-one:command_history', JSON.stringify(['old secret']));
        const { result } = renderHook(() => useServerTerminal());

        act(() => {
            result.current.command.setValue('say hello');
        });
        act(() => result.current.command.submit());

        expect(result.current.command.history).toEqual(['say hello']);
        expect(mocks.socket.send).toHaveBeenCalledWith('send command', 'say hello');
        expect(localStorage.getItem('server-one:command_history')).toBeNull();
    });

    it('clears the previous server history when the server changes', () => {
        const { result, rerender } = renderHook(() => useServerTerminal());

        act(() => {
            result.current.command.setValue('say hello');
        });
        act(() => result.current.command.submit());

        mocks.serverId = 'server-two';
        rerender();

        expect(result.current.command.history).toEqual([]);
        expect(result.current.command.value).toBe('');
    });
});
