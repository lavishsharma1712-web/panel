/** @vitest-environment jsdom */

import { cleanup, render, screen } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NodeSetupGuide from './NodeSetupGuide';

vi.mock('@tanstack/react-router', () => ({
    Link: ({ to, ...props }: ComponentProps<'a'> & { to: string }) => <a href={to} {...props} />,
}));
vi.mock('@/components/elements/alert', () => ({
    Alert: ({ title, children }: { title: string; children: ReactNode }) => (
        <div role='alert'>
            <h2>{title}</h2>
            {children}
        </div>
    ),
}));

afterEach(cleanup);

describe('NodeSetupGuide', () => {
    it('explains the required setup and links to the location and official guide', () => {
        render(<NodeSetupGuide />);

        expect(screen.getByRole('alert')).toHaveTextContent('Before you create a node');
        expect(screen.getByRole('link', { name: 'location' })).toHaveAttribute('href', '/panel/locations');
        expect(screen.getByRole('link', { name: 'Read the official node guide' })).toHaveAttribute(
            'href',
            'https://github.com/pterodactyl/documentation/blob/master/community/config/nodes/add_node.md'
        );
        expect(screen.getByRole('alert')).toHaveTextContent('Configuration');
        expect(screen.getByRole('alert')).toHaveTextContent('Allocation');
    });
});
