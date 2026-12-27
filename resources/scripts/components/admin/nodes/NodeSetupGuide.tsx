import { Link } from '@tanstack/react-router';
import { Alert } from '@/components/elements/alert';

const linkClass = 'font-medium underline underline-offset-2 hover:text-accent';

/** A short onboarding guide for the node creation screen. */
export default function NodeSetupGuide() {
    return (
        <Alert type='info' title='Before you create a node' className='mb-6 text-sm'>
            <p>
                A node is a machine running Wings. You need its connection details and a location before creating the
                panel record.
            </p>
            <ol className='mt-3 list-decimal space-y-2 pl-5'>
                <li>
                    Create a{' '}
                    <Link to='/panel/locations' className={linkClass}>
                        location
                    </Link>{' '}
                    if one does not exist yet.
                </li>
                <li>
                    Install Wings on the machine and use its domain name (or an IP address for a non-SSL node) as the
                    FQDN. Memory and disk values are in MiB.
                </li>
                <li>
                    After saving, open the node&apos;s <strong>Configuration</strong> tab to connect Wings, then add an
                    IP address and port under <strong>Allocation</strong> before creating game servers.
                </li>
            </ol>
            <a
                href='https://github.com/pterodactyl/documentation/blob/master/community/config/nodes/add_node.md'
                target='_blank'
                rel='noreferrer'
                className={`mt-3 inline-block ${linkClass}`}
            >
                Read the official node guide
            </a>
        </Alert>
    );
}
