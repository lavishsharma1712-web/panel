/** @vitest-environment jsdom */

import { cleanup, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AdminSetupChecklist from './AdminSetupChecklist';

vi.mock('@tanstack/react-router', () => ({
    Link: ({ to, ...props }: ComponentProps<'a'> & { to: string }) => <a href={to} {...props} />,
}));

afterEach(cleanup);

describe('AdminSetupChecklist', () => {
    it('provides links for each step of the initial panel setup', () => {
        render(<AdminSetupChecklist />);

        expect(screen.getByRole('heading', { name: 'Get your panel ready' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Open Locations' })).toHaveAttribute('href', '/panel/locations');
        expect(screen.getByRole('link', { name: 'Create a node' })).toHaveAttribute('href', '/panel/nodes/new');
        expect(screen.getByRole('link', { name: 'Open Nodes' })).toHaveAttribute('href', '/panel/nodes');
    });
});
